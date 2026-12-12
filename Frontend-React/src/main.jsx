import {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';

const steps = [
  ['Set the brief', 'Choose a role, company and question count. Add a PDF or TXT resume to shape the questions around your experience.'],
  ['Take the interview', 'Work through one question at a time. Type your answer or dictate it in a supported browser. You can edit each answer before submitting.'],
  ['Read your scorecard', 'Review your technical, communication and role-fit scores. Save a text report with the questions, your answers and your feedback.']
];

async function post(path, payload, controller) {
  const form = payload instanceof FormData;
  const timeout = window.setTimeout(() => controller.abort('timeout'), 45000);
  try {
    const response = await fetch('http://127.0.0.1:5000' + path, {
      method: 'POST', headers: form ? {} : {'Content-Type': 'application/json'},
      body: form ? payload : JSON.stringify(payload), signal: controller.signal
    });
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('Unreadable response from Flask (HTTP ' + response.status + ').'); }
    if (!response.ok) throw new Error(data.error || 'Request failed (HTTP ' + response.status + ').');
    return data;
  } catch (err) {
    if (controller.signal.aborted) {
      const message = controller.signal.reason === 'timeout' ? 'No response within 45 seconds.' : 'Stopped waiting.';
      throw new Error(message + (path === '/evaluate' ? ' Your answers are still here. Retry with the same answers to retrieve a completed score.' : ' Your brief is still here.'));
    }
    if (err instanceof TypeError) throw new Error('Could not reach Flask. Check that it is running on port 5000.');
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}

function Wordmark() {
  return <span className="brand"><img src="./assets/mark.png" width="32" height="32" alt=""/>HireMate<span className="brand-dot">.</span></span>;
}
function Arrow(){return <span className="arrow" aria-hidden="true"/>}
function Home({start}) {
  return <>
    <section className="hero">
      <div className="intro">
        <p className="eyebrow"><i/> The interview studio</p>
        <h1>Interview<br/><em>rehearsal.</em></h1>
        <p className="lead">A practice room for your next role. Bring your resume, take the interview, and get feedback on what you said.</p>
        <button className="primary" onClick={start}>Start a rehearsal <Arrow/></button>
      </div>
      <figure className="cover">
        <img src="./assets/studio-1320.webp" srcSet="./assets/studio-720.webp 720w, ./assets/studio-1320.webp 1320w" sizes="(max-width: 740px) 100vw, 52vw" width="1320" height="880" alt="An orange field recorder resting on interview cue cards and an olive cutting mat" fetchPriority="high"/>
        <figcaption><span>HIREMATE / FIELD RECORDER</span><span aria-hidden="true">HM–01</span></figcaption>
      </figure>
    </section>
    <section className="method" id="method"><div className="section-heading"><p className="eyebrow"><i/> Field guide</p><h2>How it works<span>.</span></h2></div>
      <div className="steps">{steps.map(([name,description],i)=><article key={name}><span className="number">0{i+1}</span><h3>{name}</h3><p>{description}</p></article>)}</div>
    </section>
  </>;
}

function App() {
  const [studioOpen,setStudioOpen]=useState(() => window.location.hash === '#studio');
  const [studioStep,setStudioStep]=useState('setup');
  const page = studioOpen ? studioStep : 'home';
  const [role,setRole]=useState(''), [company,setCompany]=useState('');
  const [count,setCount]=useState(3), [file,setFile]=useState(null), [review,setReview]=useState(null);
  const [session,setSession]=useState(null), [answers,setAnswers]=useState([]), [index,setIndex]=useState(0);
  const [score,setScore]=useState(null), [busy,setBusy]=useState(''), [error,setError]=useState('');
  const [recording,setRecording]=useState(false);
  const speech=useRef(null), lock=useRef(false), pageTitle=useRef(null), first=useRef(true);
  const pending = useRef(null);
  const Recognizer=window.SpeechRecognition || window.webkitSpeechRecognition;
  useEffect(()=>{
    if(first.current){first.current=false;return;}
    window.scrollTo(0,0);pageTitle.current?.focus({preventScroll:true});
  },[page,index]);
  useEffect(()=>()=>speech.current?.abort(),[]);
  useEffect(() => {
    function syncLocation() {
      const open = window.location.hash === '#studio';
      if (!open) { speech.current?.abort(); pending.current?.abort(); }
      setStudioOpen(open);
    }
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('hashchange', syncLocation);
    return () => {
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('hashchange', syncLocation);
    };
  }, []);

  function openSetup(){
    if (!studioOpen) {
      window.history.pushState({hireMateStudio: true}, '', '#studio');
      setStudioOpen(true);
      if (lock.current) return;
    }
    setRole('');setCompany('');setCount(3);setFile(null);setReview(null);setSession(null);
    setScore(null);setError('');setStudioStep('setup');
  }
  function backToHome() {
    if (window.history.state?.hireMateStudio) {
      window.history.back();
    } else {
      // A bookmarked studio URL can be the first entry in the tab.
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setStudioOpen(false);
    }
  }
  function selectFile(event){
    setFile(event.target.files?.[0] || null);setReview(null);setError('');
  }
  async function startSession(e){
    e.preventDefault(); if(lock.current)return;
    if(!role.trim()){setError('Enter a job role.');return;}
    if(file && (!/\.(pdf|txt)$/i.test(file.name) || file.size>5*1024*1024)){
      setError('Choose a PDF or TXT file up to 5 MiB.');return;
    }
    lock.current=true;setError('');
    const controller = new AbortController(); pending.current = controller;
    try {
      let saved=review;
      if(file && !saved){
        setBusy('Reviewing resume…');
        const form=new FormData();form.append('resume',file);form.append('role',role.trim());
        saved=await post('/resume-score',form,controller);setReview(saved);
      }
      setBusy('Preparing questions…');
      const interview=await post('/interview',{jobRole:role.trim(),companyName:company.trim(),numQuestions:count,resume_id:saved?.resume_id},controller);
      setSession(interview);setAnswers(interview.questions.map(()=>''));setIndex(0);setStudioStep('interview');
    } catch(e){setError(e.message);} finally{pending.current=null;lock.current=false;setBusy('');}
  }
  function writeAnswer(value){setAnswers(old=>old.map((a,i)=>i===index?value:a));}
  function dictate(){
    if(recording){speech.current?.stop();return;}
    if(!Recognizer)return;
    const input=new Recognizer();speech.current=input;input.lang=navigator.language || 'en-US';
    input.onresult=e=>setAnswers(old=>old.map((a,i)=>i===index?(a+' '+e.results[0][0].transcript).trim().slice(0,5000):a));
    input.onerror=()=>setError('Dictation unavailable. Check microphone permission or type your answer.');
    input.onend=()=>{setRecording(false);speech.current=null;};
    try {setError('');input.start();setRecording(true);}catch {setError('Microphone unavailable. You can type your answer.');}
  }
  async function next(e){
    e.preventDefault();if(recording || lock.current || !answers[index].trim())return;
    setError('');
    if(index<answers.length-1){setIndex(index+1);return;}
    lock.current=true;setBusy('Scoring your answers…');setStudioStep('scoring');
    const controller = new AbortController(); pending.current = controller;
    try {
      const result=await post('/evaluate',{interview_id:session.interview_id,answers:answers.map(a=>a.trim())},controller);
      setScore(result);setStudioStep('results');
    }catch(e){setError(e.message);setStudioStep('interview');}finally{pending.current=null;lock.current=false;setBusy('');}
  }
  function report(){
    const lines=['HireMate — Interview scorecard',role,company,'Interview '+session.interview_id,
      'Overall: '+score.total_score+'/100',...['technical','communication','role_fit'].map(k=>k+': '+score[k]+'/10'),
      score.feedback,review?.evaluation,...session.questions.map((q,i)=>q.text+'\n'+answers[i])];
    const url=URL.createObjectURL(new Blob([lines.filter(Boolean).join('\n\n')],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='HireMate-scorecard.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const notice=error && <p className="error" role="alert">{error}</p>;
  return <>
    <header><div className="headinner"><Wordmark/>{page==='home'?<nav><a href="#method">Field guide</a><button onClick={openSetup}>Open studio <Arrow/></button></nav>:<span className="header-step">{({setup:'Session brief',interview:'Interview in progress',scoring:'Preparing scorecard',results:'Interview scorecard'})[page]}</span>}</div></header>
    <main>
    {page==='home' && <Home start={openSetup}/>}
    {page!=='home' && <div className="work">
      <aside><p className="eyebrow"><i/> Practice session</p><ol>{['Your brief','Interview','Scorecard'].map((s,i)=><li key={s} aria-current={['setup','interview','results'][i]===(page==='scoring'?'results':page)?'step':undefined}><span>0{i+1}</span>{s}</li>)}</ol>
        {page!=='setup' && <p className="aside-role">{role}<small>{company}</small></p>}</aside>
      <div className="sheet">
      {page==='setup' && <form onSubmit={startSession}><h1 tabIndex="-1" ref={pageTitle}>Your brief<span>.</span></h1>
        <p>Choose what you want to practice.</p>
        <fieldset disabled={!!busy}><label>Job role<input required maxLength={200} placeholder="e.g. Backend developer" value={role} onChange={e=>{setRole(e.target.value);setReview(null);}}/></label>
        <label>Company <small>(optional)</small><input maxLength={200} placeholder="Company name" value={company} onChange={e=>setCompany(e.target.value)}/></label>
        <label>Questions<select value={count} onChange={e=>setCount(Number(e.target.value))}>{Array.from({length:10},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
        <label>Resume <small>(optional · PDF or TXT · up to 5 MiB)</small><input type="file" accept=".txt,.pdf" onChange={selectFile}/></label>
        <p className="hint">Uploaded resume text and interview answers are sent to Gemini for feedback.</p>
        {notice}<div className="actions"><button className="primary">{busy || 'Prepare interview'} <Arrow/></button><button type="button" className="plain" onClick={backToHome}>Back</button></div></fieldset>{busy && <button className="plain" type="button" onClick={()=>pending.current?.abort()}>Stop waiting</button>}</form>}
      {page==='interview' && <form onSubmit={next}><p className="eyebrow">Question {index+1} / {answers.length}</p>
        <progress value={index+1} max={answers.length} aria-label="Interview progress"/>
        <h1 className="question" tabIndex="-1" ref={pageTitle}>{session.questions[index].text}</h1>
        <label>Your answer<textarea required maxLength={5000} disabled={!!busy} rows={6} value={answers[index]} onChange={e=>writeAnswer(e.target.value)}/></label>
        <div className="meta"><span>{answers[index].length} / 5000</span>{Recognizer && <button className="plain" type="button" disabled={!!busy} onClick={dictate}>{recording?'Stop dictation':'Dictate answer'}</button>}</div>
        {notice}<div className="actions"><button className="primary" disabled={!answers[index].trim()||!!busy||recording}>{busy || (index===answers.length-1?'Get scorecard':'Next question')} <Arrow/></button>
        {index>0 && <button type="button" disabled={!!busy||recording} className="plain" onClick={()=>{setError('');setIndex(index-1);}}>Previous</button>}</div></form>}
      {page==='scoring' && <section><h1 ref={pageTitle} tabIndex="-1">Scorecard<span>.</span></h1>
        <p role="status">Scoring your answers…</p><p>Your answers are here while HireMate waits for the evaluator.</p>
        <div className="actions"><button type="button" className="plain" onClick={()=>pending.current?.abort()}>Stop waiting</button></div>
      </section>}
      {page==='results' && <><h1 tabIndex="-1" ref={pageTitle}>Scorecard<span>.</span></h1>
        <div className="score"><strong>{score.total_score}</strong><span>/ 100</span></div>
        <dl>{[['Technical','technical'],['Communication','communication'],['Role fit','role_fit']].map(([label,key])=><div key={key}><dt>{label}</dt><dd>{score[key]} / 10</dd></div>)}</dl>
        <h2>Interview feedback</h2><p className="feedback">{score.feedback}</p>{review && <details><summary>Resume review</summary><p className="feedback">{review.evaluation}</p></details>}
        <div className="actions"><button className="primary" onClick={report}>Download report</button><button className="plain" onClick={openSetup}>New rehearsal</button></div></>}
      </div></div>}
    </main><footer><Wordmark/><span>Interview practice studio</span></footer>
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);
