CREATE OR REPLACE FUNCTION public.cp_hardware_press(p_identifier text, p_hash text, p_event uuid, p_choice integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE d public.hardware_devices; s public.classroom_sessions; p public.student_participants; q public.quiz_questions; e public.hardware_events; r public.understanding_rounds;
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
IF EXISTS(SELECT 1 FROM public.quiz_responses WHERE question_id=q.id AND participant_id=p.id) THEN RAISE EXCEPTION 'Already answered'; END IF;
INSERT INTO public.quiz_responses(session_id,question_id,participant_id,choice) VALUES(s.id,q.id,p.id,p_choice);
q.distribution[p_choice+1]:=q.distribution[p_choice+1]+1;
UPDATE public.quiz_questions SET distribution=q.distribution WHERE id=q.id;
ELSE
SELECT * INTO r FROM public.understanding_rounds WHERE session_id=s.id AND closes_at>now() ORDER BY position DESC LIMIT 1;
IF r.id IS NULL THEN RAISE EXCEPTION 'Answering is closed'; END IF;
IF EXISTS(SELECT 1 FROM public.understanding_responses WHERE round_id=r.id AND participant_id=p.id) THEN RAISE EXCEPTION 'Already answered'; END IF;
INSERT INTO public.understanding_responses(session_id,participant_id,choice,round_id) VALUES(s.id,p.id,p_choice,r.id);
r.feedback[p_choice+1]:=r.feedback[p_choice+1]+1;
UPDATE public.understanding_rounds SET feedback=r.feedback,total_responses=total_responses+1,participated=participated+1 WHERE id=r.id;
s.feedback[p_choice+1]:=s.feedback[p_choice+1]+1;
END IF;
INSERT INTO public.hardware_events(id,device_id,session_id,choice) VALUES(p_event,d.id,s.id,p_choice);
UPDATE public.classroom_sessions SET total_responses=total_responses+1,participated=participated+CASE WHEN p.participated THEN 0 ELSE 1 END,feedback=s.feedback WHERE id=s.id;
UPDATE public.student_participants SET participated=true WHERE id=p.id;
RETURN jsonb_build_object('accepted',true,'duplicate',false);
END $function$;

CREATE OR REPLACE FUNCTION public.cp_device_state(p_identifier text, p_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE d public.hardware_devices; s public.classroom_sessions; p public.student_participants; q public.quiz_questions; r public.understanding_rounds; answer integer; done boolean;
BEGIN
SELECT * INTO d FROM public.hardware_devices WHERE device_identifier=p_identifier AND credential_hash=p_hash AND enabled;
IF d.id IS NULL THEN RAISE EXCEPTION 'Invalid device credentials'; END IF;
SELECT * INTO s FROM public.classroom_sessions WHERE teacher_id=d.teacher_id AND status='active' AND source='hardware';
IF s.id IS NULL THEN
RETURN jsonb_build_object('session','none','mode','idle','phase','idle','accepting',false,'submitted',false,'led','red','ms_left',0,'round',NULL,'question',NULL,'reveal_result',NULL);
END IF;
SELECT * INTO p FROM public.student_participants WHERE session_id=s.id AND token_hash=d.id::text;
IF p.id IS NULL THEN
RETURN jsonb_build_object('session','unassigned','mode','idle','phase','idle','accepting',false,'submitted',false,'led','red','ms_left',0,'round',NULL,'question',NULL,'reveal_result',NULL);
END IF;
IF s.mode='quiz' THEN
SELECT * INTO q FROM public.quiz_questions WHERE session_id=s.id ORDER BY position DESC LIMIT 1;
IF q.id IS NULL OR q.state='draft' THEN
RETURN jsonb_build_object('session','active','mode','quiz','phase','waiting','accepting',false,'submitted',false,'led','red','ms_left',0,'round',NULL,'question',q.position,'reveal_result',NULL);
END IF;
SELECT choice INTO answer FROM public.quiz_responses WHERE question_id=q.id AND participant_id=p.id;
RETURN jsonb_build_object('session','active','mode','quiz','phase',q.state,
'accepting',q.state='open' AND answer IS NULL,
'submitted',answer IS NOT NULL,
'led',CASE WHEN q.state='open' AND answer IS NULL THEN 'yellow' WHEN q.state='open' THEN 'green' WHEN q.state='revealed' AND answer=q.correct THEN 'blink' ELSE 'red' END,
'ms_left',0,'round',NULL,'question',q.position,
'reveal_result',CASE WHEN q.state<>'revealed' THEN NULL WHEN answer IS NULL THEN 'unanswered' WHEN answer=q.correct THEN 'correct' ELSE 'incorrect' END);
END IF;
SELECT * INTO r FROM public.understanding_rounds WHERE session_id=s.id ORDER BY position DESC LIMIT 1;
IF r.id IS NULL THEN
RETURN jsonb_build_object('session','active','mode','understanding','phase','waiting','accepting',false,'submitted',false,'led','red','ms_left',0,'round',NULL,'question',NULL,'reveal_result',NULL);
END IF;
done:=EXISTS(SELECT 1 FROM public.understanding_responses WHERE round_id=r.id AND participant_id=p.id);
IF r.closes_at<=now() THEN
RETURN jsonb_build_object('session','active','mode','understanding','phase','closed','accepting',false,'submitted',done,'led','red','ms_left',0,'round',r.position,'question',NULL,'reveal_result',NULL);
END IF;
RETURN jsonb_build_object('session','active','mode','understanding','phase','open','accepting',NOT done,'submitted',done,'led',CASE WHEN done THEN 'green' ELSE 'yellow' END,
'ms_left',greatest(0,floor(extract(epoch FROM (r.closes_at-now()))*1000))::integer,'round',r.position,'question',NULL,'reveal_result',NULL);
END $function$;

REVOKE ALL ON FUNCTION public.cp_device_state(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cp_device_state(text,text) TO service_role;