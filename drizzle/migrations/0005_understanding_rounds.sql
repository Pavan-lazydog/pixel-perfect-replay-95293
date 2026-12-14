CREATE TABLE public.understanding_rounds(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 session_id uuid NOT NULL REFERENCES public.classroom_sessions(id) ON DELETE CASCADE,
 position integer NOT NULL,
 started_at timestamptz NOT NULL DEFAULT now(),
 closes_at timestamptz NOT NULL,
 feedback integer[] NOT NULL DEFAULT ARRAY[0,0,0,0],
 total_responses integer NOT NULL DEFAULT 0,
 participated integer NOT NULL DEFAULT 0,
 UNIQUE(session_id,position));
GRANT SELECT ON public.understanding_rounds TO authenticated; GRANT ALL ON public.understanding_rounds TO service_role;
ALTER TABLE public.understanding_rounds ENABLE ROW LEVEL SECURITY;
CREATE POLICY round_owner ON public.understanding_rounds FOR SELECT TO authenticated USING(session_id IN (SELECT id FROM public.classroom_sessions WHERE teacher_id=(select auth.uid())));
ALTER TABLE public.understanding_responses ADD COLUMN round_id uuid REFERENCES public.understanding_rounds(id) ON DELETE SET NULL;
CREATE INDEX understanding_response_round ON public.understanding_responses(round_id,participant_id);
ALTER PUBLICATION supabase_realtime ADD TABLE public.understanding_rounds;

CREATE OR REPLACE FUNCTION public.cp_control(p_session uuid,p_action text,p_payload jsonb DEFAULT '{}'::jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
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
UPDATE public.quiz_questions SET state=p_action WHERE id=q.id;
UPDATE public.classroom_sessions SET mode='quiz' WHERE id=s.id;
ELSIF p_action='end' THEN
UPDATE public.understanding_rounds SET closes_at=now() WHERE session_id=s.id AND closes_at>now();
UPDATE public.quiz_questions SET state='closed' WHERE session_id=s.id AND state='open';
UPDATE public.classroom_sessions SET status='ended',ended_at=now() WHERE id=s.id RETURNING * INTO s;
SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.position),'[]'::jsonb) INTO qs FROM (SELECT *,greatest(0,s.joined-(SELECT count(*) FROM public.quiz_responses r2 WHERE r2.question_id=quiz_questions.id)) AS unanswered FROM public.quiz_questions WHERE session_id=s.id) x;
SELECT coalesce(jsonb_agg(jsonb_build_object('position',position,'started_at',started_at,'closes_at',closes_at,'feedback',feedback,'total_responses',total_responses,'participated',participated) ORDER BY position),'[]'::jsonb) INTO rs FROM public.understanding_rounds WHERE session_id=s.id;
INSERT INTO public.period_reports(session_id,teacher_id,title,report) VALUES(s.id,s.teacher_id,s.title,jsonb_build_object('session',to_jsonb(s),'questions',qs,'rounds',rs)) ON CONFLICT(session_id) DO NOTHING;
DELETE FROM public.understanding_rounds WHERE session_id=s.id;
ELSE RAISE EXCEPTION 'Unknown action'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.cp_hardware_press(p_identifier text,p_hash text,p_event uuid,p_choice integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.hardware_devices; s public.classroom_sessions; p public.student_participants; q public.quiz_questions; e public.hardware_events; previous integer; r public.understanding_rounds; first_in_round boolean;
BEGIN
SELECT * INTO d FROM public.hardware_devices WHERE device_identifier=p_identifier AND credential_hash=p_hash AND enabled;
IF d.id IS NULL THEN RAISE EXCEPTION 'Invalid device credentials'; END IF;
SELECT * INTO s FROM public.classroom_sessions WHERE teacher_id=d.teacher_id AND status='active' AND source='hardware' FOR UPDATE;
IF s.id IS NULL THEN RAISE EXCEPTION 'No active hardware class'; END IF;
SELECT * INTO e FROM public.hardware_events WHERE id=p_event;
IF e.id IS NOT NULL THEN
IF e.device_id<>d.id OR e.session_id<>s.id OR e.choice<>p_choice THEN RAISE EXCEPTION 'Event conflict'; END IF;
RETURN jsonb_build_object('accepted',true,'duplicate',true);
END IF;
IF p_choice IS NULL OR p_choice NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'Invalid colour'; END IF;
SELECT * INTO p FROM public.student_participants WHERE session_id=s.id AND token_hash=d.id::text;
IF p.id IS NULL THEN RAISE EXCEPTION 'Device not assigned to this class'; END IF;
IF s.mode='quiz' THEN
SELECT * INTO q FROM public.quiz_questions WHERE session_id=s.id ORDER BY position DESC LIMIT 1;
IF q.id IS NULL OR q.state<>'open' THEN RAISE EXCEPTION 'Answering is closed'; END IF;
SELECT choice INTO previous FROM public.quiz_responses WHERE question_id=q.id AND participant_id=p.id;
INSERT INTO public.quiz_responses(session_id,question_id,participant_id,choice) VALUES(s.id,q.id,p.id,p_choice) ON CONFLICT(question_id,participant_id) DO UPDATE SET choice=excluded.choice;
IF previous IS NOT NULL THEN q.distribution[previous+1]:=q.distribution[previous+1]-1; END IF;
q.distribution[p_choice+1]:=q.distribution[p_choice+1]+1;
UPDATE public.quiz_questions SET distribution=q.distribution WHERE id=q.id;
ELSE
SELECT * INTO r FROM public.understanding_rounds WHERE session_id=s.id AND closes_at>now() ORDER BY position DESC LIMIT 1;
IF r.id IS NULL THEN RAISE EXCEPTION 'Answering is closed'; END IF;
first_in_round:=NOT EXISTS(SELECT 1 FROM public.understanding_responses WHERE round_id=r.id AND participant_id=p.id);
INSERT INTO public.understanding_responses(session_id,participant_id,choice,round_id) VALUES(s.id,p.id,p_choice,r.id);
r.feedback[p_choice+1]:=r.feedback[p_choice+1]+1;
UPDATE public.understanding_rounds SET feedback=r.feedback,total_responses=total_responses+1,participated=participated+CASE WHEN first_in_round THEN 1 ELSE 0 END WHERE id=r.id;
s.feedback[p_choice+1]:=s.feedback[p_choice+1]+1;
END IF;
INSERT INTO public.hardware_events(id,device_id,session_id,choice) VALUES(p_event,d.id,s.id,p_choice);
UPDATE public.classroom_sessions SET total_responses=total_responses+1,participated=participated+CASE WHEN p.participated THEN 0 ELSE 1 END,feedback=s.feedback WHERE id=s.id;
UPDATE public.student_participants SET participated=true WHERE id=p.id;
RETURN jsonb_build_object('accepted',true,'duplicate',false);
END $$;
REVOKE ALL ON FUNCTION public.cp_hardware_press(text,text,uuid,integer) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.cp_hardware_press(text,text,uuid,integer) TO service_role;
REVOKE ALL ON FUNCTION public.cp_control(uuid,text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.cp_control(uuid,text,jsonb) TO authenticated;