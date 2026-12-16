/* REFERRAL.EXE content: everything the disk says lives here, so it can be edited without touching the engine.
 *
 * These are the built-in words. Once the keeper's page has saved a version, the live site uses that version instead
 * (the Worker serves it at /api/content) and falls back to this file if the database is empty or unreachable.
 *
 * WHO IT IS ABOUT: set the name in site.config.json (see README). {name} in any line becomes the full name and {short} the short name
 * (a first name or initials). The lines below are SAMPLES: they use no pronouns, so they fit anyone. Every claim a reference makes is a
 * statement about a real person made to a real employer, so read each line, change anything that is not true or not how you would say it,
 * and delete anything you would not stand behind.
 * Rules: no em dashes or en dashes anywhere. Keep each answer body under about 230 characters (it types out
 * in a speech bubble). Keep each tag to 8 characters or fewer (it is written on the disk's label).
 * Each button text should fit in two lines on a phone. Each question keeps its id for good: the keeper's page
 * counts questions by id, so never reuse one.
 *
 * Share links: a question marked share: true is only offered when the page was opened from a share link the keeper made
 * (https://your-site.example/?s=abcde). In those lines (and in shareGreeting) {company-name} becomes the company the link was made for.
 * {company-name} is not allowed anywhere else. Plain visitors never see share lines.
 *
 * Voice: a person talking, not a press release. Contractions, short sentences, one joke at most per line,
 * no "it's not X, it's Y" turns, no lists of three. The disk is dry and a bit rueful about falling.
 */
window.REFERRAL = {
  name: window.PERSON.name,                   // from person.js, which the build writes from site.config.json
  short: window.PERSON.short,
  resumeUrl: window.PERSON.resumeUrl,         // the yellow RÉSUMÉ button, top left, and the house button after a crash (empty hides both)
  folioUrl: window.PERSON.folioUrl,           // the PORTFOLIO button next to it (empty hides it)
  fallSeconds: 300,                           // the whole fall
  shuffleQuestions: false,                    // true: the questions are offered in a random order each fall (share link questions still come first)
  pauseOnQuestions: true,                     // true: the clock waits while the question buttons are showing. false: it keeps running.

  opening: "Wait, am I falling? Yeah. I'm falling.",

  // a greeting that fits the moment: picked from the visitor's own clock
  greetings: {
    morning: "Morning. I'd offer you a coffee, but I've got no hands and we're pretty high up.",
    afternoon: "Afternoon. Hope lunch went well. I'm falling, but don't let that bother you.",
    evening: "Evening. Checking references after hours? That's either dedication or a long day. Thanks either way.",
    night: "It's the middle of the night and you're checking references. Thanks for that. I'm a floppy disk, so I'm up anyway.",
    monday: "Monday, huh. Hope the week's off to an easy start.",
    friday: "Friday. So you'd like this settled before the weekend. Fair. I'm on a deadline of my own, to be honest.",
    weekend: "Checking references on a weekend? That's above and beyond. I'd shake your hand if I had one."
  },
  // used instead of the clock greeting when the page was opened from a share link. Must contain {company-name}.
  shareGreeting: "Hello, hiring team at {company-name}. I'm falling, but don't let that bother you.",
  intro: "I'm REFERRAL.EXE, a reference for {name}, on a floppy disk, and I'm falling. Pick a question.",

  // asked after every answer. The first of these is used straight after the first answer.
  followups: [
    "Anything else you'd like to know about {name}?",
    "What else can I tell you about {short}? The ground's still a way off.",
    'Next question? Pick one.',
    "Anything else? I've got a little time left.",
    'Okay. What else about {short}?'
  ],

  // the questions, in the order they are offered (four at a time; the ones you skip come back)
  // id: never changes. q: the button. tag: the word written on the disk's label.
  // h: the headline of the answer. b: the rest of the answer.
  questions: [
    { id: "q01", q: "Would you hire {short}?", tag: "YES",
      h: "I would, if I had a payroll.",
      b: "If I needed someone to work out why a computer was misbehaving, I'd give {short} a call. Of course, I'm a floppy disk, so my hiring authority is somewhat limited." },
    { id: "q02", q: "What are they particularly good at?", tag: "BUILDS",
      h: "Figuring out how things work.",
      b: "Give {short} something unfamiliar and they will want to know how it works. Replace this answer with something specific and true about your person." },
    { id: "q03", q: "What are they like when everything goes wrong?", tag: "CALM",
      h: "A good person to have around.",
      b: "They try to work out what is actually wrong before they start changing things. Even now, as I hurtle toward the ground, they would probably ask if I've been backed up." },
    { id: "q04", q: "What are they actually like to work with?", tag: "EASY",
      h: "Pretty easy to talk to.",
      b: "Patient with people. You can ask what you think is a silly question without being made to feel silly for asking it." },
    { id: "q05", q: "What happens when someone tells them they're wrong?", tag: "LISTENS",
      h: "They'll hear the person out.",
      b: "If someone points out something that was missed, {short} would rather know about it. If there's a better way to do something, they're open to changing what they've done." },
    { id: "q06", q: "Come on, they must have a bad habit. What is it?", tag: "FUSSY",
      h: "Hard to call something good enough.",
      b: "Sometimes they spend more time on the little details than they need to. You may have to tell them it's done." },
    { id: "q07", q: "What do they do when they don't know something?", tag: "CURIOUS",
      h: "Usually, they go and find out.",
      b: "They read up on it and build something small to see if they understand it. That's a big part of how they learn." },
    { id: "q08", q: "Can I leave them to get on with a project?", tag: "SOLO OK",
      h: "Sure. Just say what you need.",
      b: "Used to working things out alone, but happy to ask when a question will save a guess." },
    { id: "q09", q: "Are they good at keeping people in the loop?", tag: "CLEAR",
      h: "A believer in writing things down.",
      b: "They document what they've built so somebody else can come along later and understand it. Quite often that somebody is them." },
    { id: "q10", q: "Does {short} actually finish what they start?", tag: "FINISHES",
      h: "Well, you and I are talking, aren't we?",
      b: "Projects get out into the world, and then get tidied up afterward. Getting something to run once isn't the end of the job." },
    { id: "q11", q: "I have to ask. Why a talking floppy disk?", tag: "WHY NOT",
      h: "Apparently, a normal portfolio wasn't enough.",
      b: "{short} wanted to see whether a floppy disk could hold a conversation. And here we are. I was rather hoping for a desk job, but falling on a screen seems to be my lot in life." },
    { id: "q12", q: "Aren't you a little biased?", tag: "BIASED",
      h: "{short} did write my answers, so there's that.",
      b: "I'm a bit of fun, not an independent employment reference. If you want to speak with a real person, ask for references. I won't take it personally. I'm mostly plastic." },
    { id: "q13", share: true, q: "Why should {company-name} interview {short}?", tag: "WHY",
      h: "Well, you've already interviewed a floppy disk.",
      b: "Surely talking to the person who made it is the next logical step. Ask about something they've built, or a nasty problem they've solved." },
    { id: "q14", share: true, q: "What would a first week at {company-name} look like?", tag: "DAY ONE",
      h: "Probably buried in documentation.",
      b: "Training, reading, meeting the people and learning how everything fits together at {company-name}. Expect plenty of questions." },
    { id: "q15", share: true, q: "Do you think {short} would fit in at {company-name}?", tag: "FIT",
      h: "I think they're worth talking to.",
      b: "I don't know everyone at {company-name}, but if you want someone who enjoys solving problems and explains things without talking over people, I'd introduce you." }
  ],

  // once every question is asked and there is sky left: the disk becomes an oracle, and every answer is a good one
  oracleIntro: "That's every question I had, so I'm switching to my other job: oracle.exe. Ask me anything about {short}, out loud or in your head, then tap me.",
  oracleReprompts: [
    'Another? Ask it, then tap me.',
    "Go on, there's still some sky left.",
    'Next question. Then tap.',
    'I can do a few more. Ask away.',
    "Ask another. The ground's getting closer, so don't wait too long."
  ],
  // [headline, the rest, 'y' for a yes nod or 'm' for a maybe tilt]
  oracleAnswers: [
    ['Certain.', 'As certain as a write-protect tab.', 'y'],
    ['Without a doubt.', 'I checked every sector. Twice.', 'y'],
    ['Yes, definitely.', "Check it if you like. It'll come out the same.", 'y'],
    ['You can count on it.', 'And on them.', 'y'],
    ['Most likely.', "For a disk, that's a pretty firm yes.", 'y'],
    ['Outlook good.', "Better than good, really. I'm trying to be modest.", 'y'],
    ['Yes.', 'Go on, ask the next one.', 'y'],
    ['As I see it, yes.', "I'm seeing it upside down, but it's still yes.", 'y'],
    ['Signs point to yes.', "I'm the sign. I'm pointing.", 'y'],
    ['Absolutely.', "That's not a guess. It's a reference.", 'y'],
    ['Yes, and then some.', "There's more where that came from.", 'y'],
    ['Reply hazy, but hopeful.', "It's only hazy because I'm in a cloud. The answer's yes.", 'm'],
    ['Ask again later.', 'You will get the same answer later. I just like the drama.', 'm'],
    ['Concentrate and ask again.', 'Go on. Still yes.', 'm']
  ],

  // the landing. {n} is the number of questions that went unasked.
  crashUnasked: [
    "I've landed. {n} questions never got asked. The ground is no good at references.",
    'Gravity wins this time. {n} questions are still unasked. Fall again whenever you like.',
    "Splat. {n} questions are still on the disk. Fall again and I'll take them."
  ],
  crashAll: [
    "I've landed, and you got every question. That's more than most references manage.",
    'Hard landing, but you got the full reference.'
  ]
};

/** apply the keeper's saved version over the built-in words (used by the page and by the keeper's page).
 *  Anything missing or the wrong shape is ignored, so a bad save can never break the disk. */
window.REFERRAL_APPLY = function (over) {
  const R = window.REFERRAL;
  if (!over || typeof over !== 'object') return R;
  const str = v => typeof v === 'string' && v.trim() !== '';
  const strs = v => Array.isArray(v) && v.length > 0 && v.every(str);
  ['opening', 'intro', 'oracleIntro', 'shareGreeting'].forEach(k => { if (str(over[k])) R[k] = over[k]; });
  if (over.greetings && typeof over.greetings === 'object') Object.keys(R.greetings).forEach(k => { if (str(over.greetings[k])) R.greetings[k] = over.greetings[k]; });
  ['followups', 'oracleReprompts', 'crashAll'].forEach(k => { if (strs(over[k])) R[k] = over[k].slice(); });
  if (strs(over.crashUnasked) && over.crashUnasked.every(s => s.indexOf('{n}') >= 0)) R.crashUnasked = over.crashUnasked.slice();
  if (Array.isArray(over.oracleAnswers) && over.oracleAnswers.length && over.oracleAnswers.every(a => Array.isArray(a) && str(a[0]) && typeof a[1] === 'string' && (a[2] === 'y' || a[2] === 'm'))) R.oracleAnswers = over.oracleAnswers.map(a => a.slice(0, 3));
  if (Array.isArray(over.questions) && over.questions.length && over.questions.every(q => q && str(q.id) && str(q.q) && str(q.tag) && str(q.h) && typeof q.b === 'string')) R.questions = over.questions.map(q => q.share === true ? { id: q.id, q: q.q, tag: q.tag, h: q.h, b: q.b, share: true } : { id: q.id, q: q.q, tag: q.tag, h: q.h, b: q.b });
  if (typeof over.pauseOnQuestions === 'boolean') R.pauseOnQuestions = over.pauseOnQuestions;
  if (typeof over.shuffleQuestions === 'boolean') R.shuffleQuestions = over.shuffleQuestions;
  if (typeof over.fallSeconds === 'number' && over.fallSeconds >= 60 && over.fallSeconds <= 900) R.fallSeconds = Math.round(over.fallSeconds);
  return R;
};
