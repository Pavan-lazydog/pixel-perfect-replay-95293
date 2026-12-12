CREATE TABLE public.hardware_devices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), teacher_id uuid NOT NULL, device_identifier text NOT NULL UNIQUE CHECK(length(device_identifier) BETWEEN 3 AND 64), credential_hash text NOT NULL, enabled boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT(id,teacher_id,device_identifier,enabled,created_at) ON public.hardware_devices TO authenticated; GRANT ALL ON public.hardware_devices TO service_role;
ALTER TABLE public.hardware_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY hardware_owner ON public.hardware_devices FOR SELECT TO authenticated USING(teacher_id=(select auth.uid())); CREATE INDEX hardware_teacher ON public.hardware_devices(teacher_id);
CREATE TABLE public.hardware_events(id uuid PRIMARY KEY,device_id uuid NOT NULL REFERENCES public.hardware_devices(id),session_id uuid NOT NULL REFERENCES public.classroom_sessions(id),choice integer NOT NULL CHECK(choice BETWEEN 0 AND 3),created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.hardware_events TO service_role; ALTER TABLE public.hardware_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX hardware_event_session ON public.hardware_events(session_id); CREATE INDEX hardware_event_device ON public.hardware_events(device_id);
ALTER TABLE public.classroom_sessions ADD COLUMN source text NOT NULL DEFAULT 'legacy_web';
COMMENT ON COLUMN public.classroom_sessions.code IS 'DEPRECATED: legacy report reference only; never used for student joining or hardware routing.';
COMMENT ON COLUMN public.classroom_sessions.joined IS 'Legacy joined count; for hardware sessions the assigned device roster size at class start.';
REVOKE EXECUTE ON FUNCTION public.cp_student(text,text,text,integer) FROM service_role;
COMMENT ON FUNCTION public.cp_student(text,text,text,integer) IS 'DEPRECATED: student web joining is disabled.';
CREATE FUNCTION public.cp_start_hardware(p_title text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sid uuid; uid uuid;
BEGIN
uid:=(select auth.uid()); IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
IF length(trim(p_title)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Invalid class title'; END IF;
PERFORM pg_advisory_xact_lock(hashtext(uid::text));
INSERT INTO public.classroom_sessions(teacher_id,title,source) VALUES(uid,trim(p_title),'hardware') RETURNING id INTO sid;
INSERT INTO public.student_participants(session_id,token_hash) SELECT sid,id::text FROM public.hardware_devices WHERE teacher_id=uid AND enabled;
UPDATE public.classroom_sessions SET joined=(SELECT count(*) FROM public.student_participants WHERE session_id=sid) WHERE id=sid;
RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.cp_start_hardware(text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.cp_start_hardware(text) TO authenticated;
CREATE FUNCTION public.cp_hardware_press(p_identifier text,p_hash text,p_event uuid,p_choice integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.hardware_devices; s public.classroom_sessions; p public.student_participants; q public.quiz_questions; e public.hardware_events; previous integer;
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
INSERT INTO public.understanding_responses(session_id,participant_id,choice) VALUES(s.id,p.id,p_choice);
s.feedback[p_choice+1]:=s.feedback[p_choice+1]+1;
END IF;
INSERT INTO public.hardware_events(id,device_id,session_id,choice) VALUES(p_event,d.id,s.id,p_choice);
UPDATE public.classroom_sessions SET total_responses=total_responses+1,participated=participated+CASE WHEN p.participated THEN 0 ELSE 1 END,feedback=s.feedback WHERE id=s.id;
UPDATE public.student_participants SET participated=true WHERE id=p.id;
RETURN jsonb_build_object('accepted',true,'duplicate',false);
END $$;
REVOKE ALL ON FUNCTION public.cp_hardware_press(text,text,uuid,integer) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.cp_hardware_press(text,text,uuid,integer) TO service_role;