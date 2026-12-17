DROP INDEX IF EXISTS public.understanding_response_round;
CREATE UNIQUE INDEX understanding_one_response_per_round ON public.understanding_responses (round_id, participant_id);

ALTER TABLE public.hardware_events ADD COLUMN round_id uuid, ADD COLUMN question_id uuid REFERENCES public.quiz_questions(id);
COMMENT ON COLUMN public.hardware_events.round_id IS 'Target understanding round of the press; no foreign key because rounds are cleared when the period report is saved.';
CREATE INDEX hardware_event_question ON public.hardware_events (question_id);

ALTER TABLE public.quiz_questions ADD COLUMN revealed_at timestamptz;

DROP FUNCTION IF EXISTS public.cp_hardware_press(text, text, uuid, integer);

CREATE FUNCTION public.cp_hardware_press(p_identifier text, p_hash text, p_event uuid, p_choice integer, p_session uuid, p_round uuid, p_question uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE d public.hardware_devices; s public.classroom_sessions; p public.student_participants; q public.quiz_questions; e public.hardware_events; r public.understanding_rounds;
BEGIN
SELECT * INTO d FROM public.hardware_devices WHERE device_identifier=p_identifier AND credential_hash=p_hash AND enabled;
IF d.id IS NULL THEN RAISE EXCEPTION 'Invalid device credentials'; END IF;
IF p_event IS NULL OR p_session IS NULL OR (p_round IS NULL)=(p_question IS NULL) THEN RAISE EXCEPTION 'Invalid target'; END IF;
IF p_choice IS NULL OR p_choice NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'Invalid colour'; END IF;
-- Lock exactly the session the press was made for; never fall back to another one.
SELECT * INTO s FROM public.classroom_sessions WHERE id=p_session AND teacher_id=d.teacher_id AND source='hardware' FOR UPDATE;
IF s.id IS NULL THEN RAISE EXCEPTION 'Session mismatch'; END IF;
SELECT * INTO e FROM public.hardware_events WHERE id=p_event;
IF e.id IS NOT NULL THEN
IF e.device_id<>d.id OR e.session_id<>s.id OR e.choice<>p_choice OR e.round_id IS DISTINCT FROM p_round OR e.question_id IS DISTINCT FROM p_question THEN RAISE EXCEPTION 'Event conflict'; END IF;
RETURN jsonb_build_object('accepted',true,'duplicate',true);
END IF;
IF s.status<>'active' THEN RAISE EXCEPTION 'No active hardware class'; END IF;
SELECT * INTO p FROM public.student_participants WHERE session_id=s.id AND token_hash=d.id::text;
IF p.id IS NULL THEN RAISE EXCEPTION 'Device not assigned to this class'; END IF;
IF p_round IS NOT NULL THEN
SELECT * INTO r FROM public.understanding_rounds WHERE id=p_round AND session_id=s.id;
IF r.id IS NULL THEN RAISE EXCEPTION 'Stale target'; END IF;
IF s.mode<>'understanding' OR r.closes_at<=now() THEN RAISE EXCEPTION 'Answering is closed'; END IF;
INSERT INTO public.understanding_responses(session_id,participant_id,choice,round_id) VALUES(s.id,p.id,p_choice,r.id) ON CONFLICT (round_id,participant_id) DO NOTHING;
IF NOT FOUND THEN RAISE EXCEPTION 'Already answered'; END IF;
r.feedback[p_choice+1]:=r.feedback[p_choice+1]+1;
UPDATE public.understanding_rounds SET feedback=r.feedback,total_responses=total_responses+1,participated=participated+1 WHERE id=r.id;
s.feedback[p_choice+1]:=s.feedback[p_choice+1]+1;
ELSE
SELECT * INTO q FROM public.quiz_questions WHERE id=p_question AND session_id=s.id;
IF q.id IS NULL THEN RAISE EXCEPTION 'Stale target'; END IF;
IF q.state<>'open' THEN RAISE EXCEPTION 'Answering is closed'; END IF;
INSERT INTO public.quiz_responses(session_id,question_id,participant_id,choice) VALUES(s.id,q.id,p.id,p_choice) ON CONFLICT (question_id,participant_id) DO NOTHING;
IF NOT FOUND THEN RAISE EXCEPTION 'Already answered'; END IF;
q.distribution[p_choice+1]:=q.distribution[p_choice+1]+1;
UPDATE public.quiz_questions SET distribution=q.distribution WHERE id=q.id;
END IF;
INSERT INTO public.hardware_events(id,device_id,session_id,choice,round_id,question_id) VALUES(p_event,d.id,s.id,p_choice,p_round,p_question);
UPDATE public.classroom_sessions SET total_responses=total_responses+1,participated=participated+CASE WHEN p.participated THEN 0 ELSE 1 END,feedback=s.feedback WHERE id=s.id;
UPDATE public.student_participants SET participated=true WHERE id=p.id;
RETURN jsonb_build_object('accepted',true,'duplicate',false);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Event conflict';
END $function$;

REVOKE ALL ON FUNCTION public.cp_hardware_press(text, text, uuid, integer, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cp_hardware_press(text, text, uuid, integer, uuid, uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.cp_device_state(p_identifier text, p_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE d public.hardware_devices; s public.classroom_sessions; p public.student_participants; q public.quiz_questions; r public.understanding_rounds; answer integer; done boolean; blink_left integer:=0;
idle jsonb:=jsonb_build_object('mode','idle','phase','idle','accepting',false,'submitted',false,'led','red','ms_left',0,'blink_ms_left',0,'round',NULL,'question',NULL,'reveal_result',NULL,'session_id',NULL,'round_id',NULL,'question_id',NULL);
BEGIN
SELECT * INTO d FROM public.hardware_devices WHERE device_identifier=p_identifier AND credential_hash=p_hash AND enabled;
IF d.id IS NULL THEN RAISE EXCEPTION 'Invalid device credentials'; END IF;
SELECT * INTO s FROM public.classroom_sessions WHERE teacher_id=d.teacher_id AND status='active' AND source='hardware';
IF s.id IS NULL THEN RETURN idle||jsonb_build_object('session','none'); END IF;
SELECT * INTO p FROM public.student_participants WHERE session_id=s.id AND token_hash=d.id::text;
IF p.id IS NULL THEN RETURN idle||jsonb_build_object('session','unassigned'); END IF;
idle:=idle||jsonb_build_object('session','active','session_id',s.id,'mode',s.mode,'phase','waiting');
IF s.mode='quiz' THEN
SELECT * INTO q FROM public.quiz_questions WHERE session_id=s.id ORDER BY position DESC LIMIT 1;
IF q.id IS NULL THEN RETURN idle; END IF;
idle:=idle||jsonb_build_object('question',q.position,'question_id',q.id);
IF q.state='draft' THEN RETURN idle; END IF;
SELECT choice INTO answer FROM public.quiz_responses WHERE question_id=q.id AND participant_id=p.id;
IF q.state='revealed' AND answer=q.correct AND q.revealed_at IS NOT NULL AND now()<q.revealed_at+interval '3 seconds' THEN
blink_left:=greatest(1,floor(extract(epoch FROM (q.revealed_at+interval '3 seconds'-now()))*1000))::integer;
END IF;
RETURN idle||jsonb_build_object('phase',q.state,
'accepting',q.state='open' AND answer IS NULL,
'submitted',answer IS NOT NULL,
'led',CASE WHEN q.state='open' AND answer IS NULL THEN 'yellow' WHEN q.state='open' THEN 'green' WHEN blink_left>0 THEN 'blink' ELSE 'red' END,
'blink_ms_left',blink_left,
'reveal_result',CASE WHEN q.state<>'revealed' THEN NULL WHEN answer IS NULL THEN 'unanswered' WHEN answer=q.correct THEN 'correct' ELSE 'incorrect' END);
END IF;
SELECT * INTO r FROM public.understanding_rounds WHERE session_id=s.id ORDER BY position DESC LIMIT 1;
IF r.id IS NULL THEN RETURN idle; END IF;
idle:=idle||jsonb_build_object('round',r.position,'round_id',r.id);
done:=EXISTS(SELECT 1 FROM public.understanding_responses WHERE round_id=r.id AND participant_id=p.id);
IF r.closes_at<=now() THEN RETURN idle||jsonb_build_object('phase','closed','submitted',done); END IF;
RETURN idle||jsonb_build_object('phase','open','accepting',NOT done,'submitted',done,'led',CASE WHEN done THEN 'green' ELSE 'yellow' END,
'ms_left',greatest(0,floor(extract(epoch FROM (r.closes_at-now()))*1000))::integer);
END $function$;

CREATE OR REPLACE FUNCTION public.cp_control(p_session uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s public.classroom_sessions; q public.quiz_questions; qs jsonb; rs jsonb; r public.understanding_rounds;
BEGIN
SELECT * INTO s FROM public.classroom_sessions WHERE id=p_session AND teacher_id=(select auth.uid()) FOR UPDATE;
IF s.id IS NULL THEN RAISE EXCEPTION 'Session not accessible'; END IF;
IF p_action='end' AND s.status<>'active' AND EXISTS(SELECT 1 FROM public.period_reports WHERE session_id=s.id) THEN RETURN; END IF;
IF s.status<>'active' THEN RAISE EXCEPTION 'This class has ended'; END IF;
SELECT * INTO q FROM public.quiz_questions WHERE session_id=s.id ORDER BY position DESC LIMIT 1;
SELECT * INTO r FROM public.understanding_rounds WHERE session_id=s.id ORDER BY position DESC LIMIT 1;
IF p_action='understanding' OR p_action='quiz' THEN
IF q.state='open' THEN RAISE EXCEPTION 'Stop answering before changing modes'; END IF;
IF r.closes_at>now() THEN RAISE EXCEPTION 'Wait for the feedback round to finish'; END IF;
UPDATE public.classroom_sessions SET mode=p_action WHERE id=s.id;
ELSIF p_action='round' THEN
IF q.state='open' THEN RAISE EXCEPTION 'Stop answering before starting a feedback round'; END IF;
IF r.closes_at>now() THEN RAISE EXCEPTION 'A feedback round is already running'; END IF;
INSERT INTO public.understanding_rounds(session_id,position,closes_at) VALUES(s.id,coalesce(r.position,0)+1,now()+interval '10 seconds');
UPDATE public.classroom_sessions SET mode='understanding' WHERE id=s.id;
ELSIF p_action='question' THEN
IF q.state='open' OR q.state='closed' THEN RAISE EXCEPTION 'Finish and reveal the current question first'; END IF;
IF length(trim(p_payload->>'question'))<1 THEN RAISE EXCEPTION 'Enter a question'; END IF;
IF r.closes_at>now() THEN RAISE EXCEPTION 'Wait for the feedback round to finish'; END IF;
INSERT INTO public.quiz_questions(session_id,position,question,options,correct) VALUES(s.id,coalesce(q.position,0)+1,p_payload->>'question',ARRAY(SELECT jsonb_array_elements_text(p_payload->'options')),(p_payload->>'correct')::integer);
UPDATE public.classroom_sessions SET mode='quiz' WHERE id=s.id;
ELSIF p_action IN ('open','closed','revealed') THEN
IF q.id IS NULL OR (p_action='open' AND q.state<>'draft') OR (p_action='closed' AND q.state<>'open') OR (p_action='revealed' AND q.state<>'closed') THEN RAISE EXCEPTION 'Invalid quiz transition'; END IF;
UPDATE public.quiz_questions SET state=p_action,revealed_at=CASE WHEN p_action='revealed' THEN now() ELSE revealed_at END WHERE id=q.id;
UPDATE public.classroom_sessions SET mode='quiz' WHERE id=s.id;
ELSIF p_action='end' THEN
UPDATE public.understanding_rounds SET closes_at=now() WHERE session_id=s.id AND closes_at>now();
UPDATE public.quiz_questions SET state='closed' WHERE session_id=s.id AND state='open';
UPDATE public.classroom_sessions SET status='ended',ended_at=now() WHERE id=s.id RETURNING * INTO s;
SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.position),'[]'::jsonb) INTO qs FROM (SELECT *,greatest(0,s.joined-(SELECT count(*) FROM public.quiz_responses r2 WHERE r2.question_id=quiz_questions.id)) AS unanswered FROM public.quiz_questions WHERE session_id=s.id) x;
SELECT coalesce(jsonb_agg(jsonb_build_object('position',position,'started_at',started_at,'closes_at',closes_at,'feedback',feedback,'total_responses',total_responses,'participated',participated) ORDER BY position),'[]'::jsonb) INTO rs FROM public.understanding_rounds WHERE session_id=s.id;
INSERT INTO public.period_reports(session_id,teacher_id,title,report) VALUES(s.id,s.teacher_id,s.title,jsonb_build_object('session',to_jsonb(s),'questions',qs,'rounds',rs)) ON CONFLICT(session_id) DO NOTHING;
-- Source rounds are cleared only once the saved report is confirmed; any failure rolls the whole END PERIOD back.
IF NOT EXISTS(SELECT 1 FROM public.period_reports WHERE session_id=s.id) THEN RAISE EXCEPTION 'Period report was not saved'; END IF;
DELETE FROM public.understanding_rounds WHERE session_id=s.id;
ELSE RAISE EXCEPTION 'Unknown action'; END IF;
END $function$;