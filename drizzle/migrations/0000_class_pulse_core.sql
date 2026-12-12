CREATE TABLE public.classroom_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), teacher_id uuid NOT NULL, title text NOT NULL, code text NOT NULL UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)), status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','ended')), mode text NOT NULL DEFAULT 'understanding' CHECK(mode IN ('understanding','quiz')), participated integer NOT NULL DEFAULT 0, total_responses integer NOT NULL DEFAULT 0, joined integer NOT NULL DEFAULT 0, feedback integer[] NOT NULL DEFAULT ARRAY[0,0,0,0], created_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz);
GRANT SELECT,INSERT ON public.classroom_sessions TO authenticated; GRANT ALL ON public.classroom_sessions TO service_role;
ALTER TABLE public.classroom_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY session_read ON public.classroom_sessions FOR SELECT TO authenticated USING(teacher_id=(select auth.uid()));
CREATE POLICY session_create ON public.classroom_sessions FOR INSERT TO authenticated WITH CHECK(teacher_id=(select auth.uid()) AND status='active' AND participated=0 AND total_responses=0 AND joined=0 AND feedback=ARRAY[0,0,0,0]);
CREATE INDEX session_owner ON public.classroom_sessions(teacher_id,created_at DESC);
CREATE TABLE public.student_participants(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES public.classroom_sessions(id), token_hash text NOT NULL, participated boolean NOT NULL DEFAULT false, UNIQUE(session_id,token_hash));
GRANT ALL ON public.student_participants TO service_role; ALTER TABLE public.student_participants ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.understanding_responses(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),session_id uuid NOT NULL REFERENCES public.classroom_sessions(id),participant_id uuid NOT NULL REFERENCES public.student_participants(id),choice integer NOT NULL CHECK(choice BETWEEN 0 AND 3),created_at timestamptz DEFAULT now());
GRANT ALL ON public.understanding_responses TO service_role; ALTER TABLE public.understanding_responses ENABLE ROW LEVEL SECURITY;
CREATE INDEX feedback_session ON public.understanding_responses(session_id); CREATE INDEX feedback_participant ON public.understanding_responses(participant_id);
CREATE TABLE public.quiz_questions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),session_id uuid NOT NULL REFERENCES public.classroom_sessions(id),position integer NOT NULL,question text NOT NULL,options text[] NOT NULL CHECK(array_length(options,1)=4),correct integer NOT NULL CHECK(correct BETWEEN 0 AND 3),state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','open','closed','revealed')),distribution integer[] NOT NULL DEFAULT ARRAY[0,0,0,0],UNIQUE(session_id,position));
GRANT SELECT ON public.quiz_questions TO authenticated; GRANT ALL ON public.quiz_questions TO service_role; ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY question_owner ON public.quiz_questions FOR SELECT TO authenticated USING(session_id IN (SELECT id FROM public.classroom_sessions WHERE teacher_id=(select auth.uid())));
CREATE TABLE public.quiz_responses(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),session_id uuid NOT NULL REFERENCES public.classroom_sessions(id),question_id uuid NOT NULL REFERENCES public.quiz_questions(id),participant_id uuid NOT NULL REFERENCES public.student_participants(id),choice integer NOT NULL CHECK(choice BETWEEN 0 AND 3),UNIQUE(question_id,participant_id));
GRANT ALL ON public.quiz_responses TO service_role; ALTER TABLE public.quiz_responses ENABLE ROW LEVEL SECURITY;
CREATE INDEX quiz_response_session ON public.quiz_responses(session_id); CREATE INDEX quiz_response_participant ON public.quiz_responses(participant_id);
CREATE TABLE public.period_reports(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),session_id uuid NOT NULL UNIQUE REFERENCES public.classroom_sessions(id),teacher_id uuid NOT NULL,title text NOT NULL,report jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.period_reports TO authenticated; GRANT ALL ON public.period_reports TO service_role; ALTER TABLE public.period_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY report_owner ON public.period_reports FOR SELECT TO authenticated USING(teacher_id=(select auth.uid())); CREATE INDEX report_teacher ON public.period_reports(teacher_id,created_at DESC);
CREATE FUNCTION public.cp_student(p_action text,p_code text,p_hash text,p_choice integer DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.classroom_sessions; p public.student_participants; q public.quiz_questions; old_choice integer; result jsonb;
BEGIN
SELECT * INTO s FROM public.classroom_sessions WHERE code=upper(p_code) FOR UPDATE;
IF s.id IS NULL THEN RAISE EXCEPTION 'Session code not found'; END IF;
IF p_action='join' THEN
IF s.status<>'active' THEN RAISE EXCEPTION 'This class has ended'; END IF;
INSERT INTO public.student_participants(session_id,token_hash) VALUES(s.id,p_hash) ON CONFLICT DO NOTHING;
IF FOUND THEN UPDATE public.classroom_sessions SET joined=joined+1 WHERE id=s.id RETURNING * INTO s; END IF;
END IF;
SELECT * INTO p FROM public.student_participants WHERE session_id=s.id AND token_hash=p_hash;
IF p.id IS NULL THEN RAISE EXCEPTION 'Join this class first'; END IF;
SELECT * INTO q FROM public.quiz_questions WHERE session_id=s.id ORDER BY position DESC LIMIT 1;
IF p_action='respond' THEN
IF s.status<>'active' THEN RAISE EXCEPTION 'This class has ended'; END IF;
IF p_choice IS NULL OR p_choice NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'Invalid response'; END IF;
IF s.mode='understanding' THEN
INSERT INTO public.understanding_responses(session_id,participant_id,choice) VALUES(s.id,p.id,p_choice);
s.feedback[p_choice+1]:=s.feedback[p_choice+1]+1;
ELSE
IF q.id IS NULL OR q.state<>'open' THEN RAISE EXCEPTION 'Answering is closed'; END IF;
SELECT choice INTO old_choice FROM public.quiz_responses WHERE question_id=q.id AND participant_id=p.id;
INSERT INTO public.quiz_responses(session_id,question_id,participant_id,choice) VALUES(s.id,q.id,p.id,p_choice) ON CONFLICT(question_id,participant_id) DO UPDATE SET choice=excluded.choice;
IF old_choice IS NOT NULL THEN q.distribution[old_choice+1]:=q.distribution[old_choice+1]-1; END IF;
q.distribution[p_choice+1]:=q.distribution[p_choice+1]+1;
UPDATE public.quiz_questions SET distribution=q.distribution WHERE id=q.id;
END IF;
UPDATE public.classroom_sessions SET total_responses=total_responses+1,participated=participated+CASE WHEN p.participated THEN 0 ELSE 1 END,feedback=s.feedback WHERE id=s.id RETURNING * INTO s;
UPDATE public.student_participants SET participated=true WHERE id=p.id;
END IF;
result:=jsonb_build_object('code',s.code,'title',s.title,'status',s.status,'mode',s.mode,'participant',substr(p.id::text,1,8),'question',CASE WHEN q.id IS NULL THEN NULL ELSE jsonb_build_object('id',q.id,'question',q.question,'options',q.options,'state',q.state,'correct',CASE WHEN q.state='revealed' THEN q.correct ELSE NULL END,'answer',(SELECT choice FROM public.quiz_responses WHERE question_id=q.id AND participant_id=p.id)) END);
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.cp_student(text,text,text,integer) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.cp_student(text,text,text,integer) TO service_role;
CREATE FUNCTION public.cp_control(p_session uuid,p_action text,p_payload jsonb DEFAULT '{}'::jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.classroom_sessions; q public.quiz_questions; qs jsonb;
BEGIN
SELECT * INTO s FROM public.classroom_sessions WHERE id=p_session AND teacher_id=(select auth.uid()) FOR UPDATE;
IF s.id IS NULL THEN RAISE EXCEPTION 'Session not accessible'; END IF;
IF s.status<>'active' THEN RAISE EXCEPTION 'This class has ended'; END IF;
SELECT * INTO q FROM public.quiz_questions WHERE session_id=s.id ORDER BY position DESC LIMIT 1;
IF p_action='understanding' OR p_action='quiz' THEN
IF q.state='open' THEN RAISE EXCEPTION 'Stop answering before changing modes'; END IF;
UPDATE public.classroom_sessions SET mode=p_action WHERE id=s.id;
ELSIF p_action='question' THEN
IF q.state='open' OR q.state='closed' THEN RAISE EXCEPTION 'Finish and reveal the current question first'; END IF;
IF length(trim(p_payload->>'question'))<1 THEN RAISE EXCEPTION 'Enter a question'; END IF;
INSERT INTO public.quiz_questions(session_id,position,question,options,correct) VALUES(s.id,coalesce(q.position,0)+1,p_payload->>'question',ARRAY(SELECT jsonb_array_elements_text(p_payload->'options')),(p_payload->>'correct')::integer);
UPDATE public.classroom_sessions SET mode='quiz' WHERE id=s.id;
ELSIF p_action IN ('open','closed','revealed') THEN
IF q.id IS NULL OR (p_action='open' AND q.state<>'draft') OR (p_action='closed' AND q.state<>'open') OR (p_action='revealed' AND q.state<>'closed') THEN RAISE EXCEPTION 'Invalid quiz transition'; END IF;
UPDATE public.quiz_questions SET state=p_action WHERE id=q.id;
UPDATE public.classroom_sessions SET mode='quiz' WHERE id=s.id;
ELSIF p_action='end' THEN
UPDATE public.quiz_questions SET state='closed' WHERE session_id=s.id AND state='open';
UPDATE public.classroom_sessions SET status='ended',ended_at=now() WHERE id=s.id RETURNING * INTO s;
SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.position),'[]'::jsonb) INTO qs FROM (SELECT *,greatest(0,s.joined-(SELECT count(*) FROM public.quiz_responses r WHERE r.question_id=quiz_questions.id)) AS unanswered FROM public.quiz_questions WHERE session_id=s.id) x;
INSERT INTO public.period_reports(session_id,teacher_id,title,report) VALUES(s.id,s.teacher_id,s.title,jsonb_build_object('session',to_jsonb(s),'questions',qs));
ELSE RAISE EXCEPTION 'Unknown action'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.cp_control(uuid,text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.cp_control(uuid,text,jsonb) TO authenticated;
ALTER PUBLICATION supabase_realtime ADD TABLE public.classroom_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.quiz_questions;