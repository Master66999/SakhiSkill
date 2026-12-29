import { getLanguageMeta } from '../config.js';
import { buildReferenceLinks } from './referenceLinks.js';

/**
 * Clearly labelled Demo Mode generators used ONLY when SARVAM_API_KEY is not configured.
 * Every response sets `isDemo: true` so the UI displays a transparent Demo Mode notice.
 */

export function buildDemoCourse({ skill, level, goal, dailyMinutes, language }) {
  const lang = getLanguageMeta(language);
  const cleanSkill = skill.trim();
  const isHindi = lang.code === 'hi-IN';

  return {
    isDemo: true,
    title: `${cleanSkill} Mastery Path`,
    subtitle: isHindi
      ? `${level} स्तर से व्यावहारिक ${cleanSkill} सीखने की योजना (${dailyMinutes} मिनट/दिन)`
      : `A structured ${level.toLowerCase()} roadmap tailored to ${goal} (${dailyMinutes} min/day)`,
    estimatedWeeks: 3,
    modules: [
      {
        title: `Module 1: Core Foundations of ${cleanSkill}`,
        milestone: `Build your first mental model and solve core ${cleanSkill} basics`,
        lessons: [
          {
            title: `How ${cleanSkill} Works in Practice`,
            summary: `Core building blocks, syntax/terminology, and why ${cleanSkill} matters for ${goal}.`,
            durationMinutes: Math.min(dailyMinutes, 20),
          },
          {
            title: `Hands-On Building Blocks`,
            summary: `Apply foundational patterns with small, verifiable examples.`,
            durationMinutes: Math.min(dailyMinutes, 25),
          },
        ],
      },
      {
        title: `Module 2: Real-World Problem Solving`,
        milestone: `Solve realistic tasks and debug common mistakes independently`,
        lessons: [
          {
            title: `Working Through a Real Case Study`,
            summary: `Step-by-step breakdown of an industry-style ${cleanSkill} task.`,
            durationMinutes: Math.min(dailyMinutes, 25),
          },
          {
            title: `Patterns, Edge Cases & Best Practices`,
            summary: `Avoid beginner traps and write clean, reliable solutions.`,
            durationMinutes: Math.min(dailyMinutes, 25),
          },
        ],
      },
      {
        title: `Module 3: Mini Capstone & Review`,
        milestone: `Complete a portfolio-ready mini project aligned with "${goal}"`,
        lessons: [
          {
            title: `Guided Mini Project: ${cleanSkill} in Action`,
            summary: `Combine everything learned into a practical deliverable.`,
            durationMinutes: Math.min(dailyMinutes, 30),
          },
        ],
      },
    ],
  };
}

export function buildDemoLesson({ course, lesson, language }) {
  const lang = getLanguageMeta(language);
  const skill = course.skill;
  const isHindi = lang.code === 'hi-IN';

  return {
    isDemo: true,
    objectives: isHindi
      ? [
          `${lesson.title} की मूल अवधारणा को सरल शब्दों में समझना`,
          `${skill} में एक व्यावहारिक उदाहरण को लागू करना`,
          `सामान्य गलतियों (common pitfalls) से बचना सीखना`,
          `अभ्यास प्रश्न और त्वरित क्विज़ हल करना`,
        ]
      : [
          `Understand the core intuition and real-world purpose behind ${lesson.title}`,
          `Trace step-by-step how ${skill} handles inputs, edge cases, and outputs`,
          `Apply ${lesson.title} across multiple worked examples without guesswork`,
          `Avoid common beginner mistakes and verify mastery with practice`,
        ],
    explanation: isHindi
      ? `[Demo Mode — लाइव Sarvam LLM के लिए .env में SARVAM_API_KEY जोड़ें]\n\n1. मूल विचार (Intuition): ${lesson.title} (${course.level} स्तर) में हम सीखते हैं कि ${skill} वास्तविक समस्याओं को कैसे हल करता है। किसी भी नियम को रटने के बजाय, छोटे चरणों में काम करके तुरंत परिणाम देखना सबसे तेज़ तरीका है।\n\n2. चरण-दर-चरण कार्यप्रणाली: जब आप ${course.goal} के लिए ${skill} का उपयोग करते हैं, तो पहले इनपुट को स्पष्ट करें, फिर मुख्य नियम लागू करें, और अंत में आउटपुट की जाँच करें।\n\n3. सामान्य गलतियाँ: जल्दबाजी में बिना टेस्ट किए आगे बढ़ना या किनारे के मामलों (edge cases) को नज़रअंदाज़ करना सबसे आम गलती है। नीचे दिए गए उदाहरणों और संदर्भ लिंक से गहराई से अभ्यास करें।`
      : `[Demo Mode — Add SARVAM_API_KEY in .env for live Sarvam-105B generation]\n\n1. Core Intuition: In "${lesson.title}", we build practical fluency in ${skill} at a ${course.level} level. Instead of memorizing abstract rules, strong practitioners understand *why* a pattern works and when to choose it.\n\n2. Step-by-Step Mechanics: Keep your learning goal ("${course.goal}") in focus. Break the task into three repeatable stages: (a) define the exact input and constraints, (b) apply the core ${skill} transformation cleanly, and (c) verify the output on both normal and edge-case inputs.\n\n3. Real-World Context: In production teams, ${lesson.title} is rarely used in isolation—it connects directly to performance, readability, and reliability.\n\n4. Common Pitfalls to Avoid: Beginners often skip boundary checks (empty inputs, zero values, unexpected types) or overcomplicate the first solution. Start simple, test early, and explore the reference links below for deeper study.`,
    examples: [
      {
        title: `Example 1: Core Pattern in ${lesson.title}`,
        description: `Notice how each step transforms the input cleanly and stays easy to verify.`,
        code:
          skill.toLowerCase().includes('sql')
            ? `SELECT learner_name, COUNT(*) AS lessons_done\nFROM progress\nWHERE status = 'completed'\nGROUP BY learner_name\nORDER BY lessons_done DESC;`
            : skill.toLowerCase().includes('python')
              ? `def calculate_streak(days_completed):\n    streak = 0\n    for done in reversed(days_completed):\n        if not done:\n            break\n        streak += 1\n    return streak\n\nprint(calculate_streak([True, False, True, True]))  # 2`
              : `Step 1: Define the goal clearly -> "${course.goal}"\nStep 2: Break into 1 small verifiable action\nStep 3: Test with sample input and inspect the result`,
      },
      {
        title: `Example 2: Handling Edge Cases & Trade-offs`,
        description: `Production-ready work always checks empty, boundary, or invalid inputs before returning.`,
        code:
          skill.toLowerCase().includes('sql')
            ? `SELECT COALESCE(category, 'Uncategorized') AS category,\n       ROUND(AVG(score), 1) AS avg_score\nFROM quiz_attempts\nGROUP BY category;`
            : skill.toLowerCase().includes('python')
              ? `def safe_average(scores):\n    if not scores:\n        return 0.0\n    return round(sum(scores) / len(scores), 2)\n\nprint(safe_average([]))        # 0.0\nprint(safe_average([85, 92]))  # 88.5`
              : `Input Check -> Guard against empty/invalid state\nCore Action -> Execute minimal clean logic\nVerification -> Confirm output matches expected contract`,
      },
    ],
    keyTakeaways: [
      `Start with a clear small input and verify output early.`,
      `Connect every ${skill} rule to a concrete real-world use case.`,
      `Always test boundary and empty edge cases before moving on.`,
      `Practice daily for ${course.dailyMinutes} minutes and review the reference links below.`,
    ],
    sources: buildReferenceLinks({ skill, lessonTitle: lesson.title }),
    exercise: {
      prompt: `In your own words (or short snippet), explain how you would apply "${lesson.title}" in ${skill} to make progress toward "${course.goal}".`,
      hint: `Mention the input, the core step/rule, and how you would check that the result is right.`,
    },
    knowledgeCheck: [
      {
        question: `What is the most effective way to master "${lesson.title}" in ${skill}?`,
        options: [
          'Memorize definitions without testing examples',
          'Break the task into small steps and verify each output',
          'Skip exercises and jump straight to advanced topics',
          'Avoid checking edge cases',
        ],
        correctIndex: 1,
        explanation:
          'Breaking problems into small verifiable steps builds real intuition and catches errors early.',
      },
      {
        question: `When practicing ${skill} for ${course.dailyMinutes} minutes daily, what helps retention most?`,
        options: [
          'Passive reading only',
          'Combining a concise concept with an active exercise',
          'Changing topics every 2 minutes',
          'Skipping knowledge checks',
        ],
        correctIndex: 1,
        explanation:
          'Active recall through hands-on exercises reinforces concepts far better than passive reading.',
      },
    ],
  };
}

export function buildDemoTutorReply({ message, course, lesson, language }) {
  const lang = getLanguageMeta(language);
  const skill = course?.skill || 'this skill';
  return {
    isDemo: true,
    reply:
      lang.code === 'hi-IN'
        ? `[Demo Mode] आपने पूछा: "${message}"।\n\n${skill} (${lesson?.title || 'वर्तमान पाठ'}) के संदर्भ में सरल नियम यह है: पहले छोटे उदाहरण से शुरुआत करें, फिर धीरे-धीरे वास्तविक डेटा पर लागू करें। लाइव Sarvam 105B ट्यूटर उत्तर के लिए कृपया .env में SARVAM_API_KEY जोड़ें।`
        : `[Demo Mode — Add SARVAM_API_KEY in .env for live Sarvam-105B-Conversations]\n\nGreat question about "${message}"! In the context of ${skill}${lesson ? ` (${lesson.title})` : ''}, think of it as a 3-step loop: (1) identify what input you have, (2) apply one clean rule or transformation, and (3) test with a tiny example before scaling up. Want to try writing a quick example together?`,
    model: 'demo-mode',
  };
}

export function buildDemoQuiz({ course, lessons, language }) {
  const skill = course.skill;
  const topicNames = lessons.map((l) => l.title).slice(0, 3).join(', ') || skill;
  return {
    isDemo: true,
    title: `${skill} Checkpoint Quiz (${language})`,
    questions: [
      {
        question: `Which habit accelerates practical learning across ${topicNames}?`,
        options: [
          'Reading passively without writing or testing examples',
          'Applying each concept immediately in a small exercise',
          'Waiting until the end of the month to practice',
          'Ignoring feedback on incorrect answers',
        ],
        correctIndex: 1,
        explanation:
          'Immediate application turns abstract concepts into durable skill memory.',
      },
      {
        question: `When stuck on a ${course.level}-level ${skill} problem, what is the best first debugging step?`,
        options: [
          'Delete everything and start over blindly',
          'Simplify to the smallest failing input and inspect assumptions',
          'Assume the tool is broken',
          'Skip the problem permanently',
        ],
        correctIndex: 1,
        explanation:
          'Isolating the smallest failing case quickly reveals whether the issue is input, logic, or syntax.',
      },
      {
        question: `How does setting a ${course.dailyMinutes}-minute daily goal help with "${course.goal}"?`,
        options: [
          'It creates consistent momentum and compounding retention',
          'It replaces the need for hands-on practice',
          'It guarantees zero mistakes',
          'It eliminates the need to review fundamentals',
        ],
        correctIndex: 0,
        explanation:
          'Short, consistent daily sessions build compounding fluency without burnout.',
      },
    ],
  };
}

export function buildDemoInterviewQuestions({ roleTitle, difficulty, questionCount = 3 }) {
  const pool = [
    {
      question: `Walk me through how you would design or structure a core ${roleTitle} feature from scratch at a ${difficulty} level.`,
      focusArea: 'Architecture & Problem Decomposition',
      expectedKeyPoints: ['Requirements clarification', 'Trade-offs', 'Edge cases & testing'],
    },
    {
      question: `Tell me about a tricky bug, bottleneck, or failure you faced in ${roleTitle} and how you diagnosed it.`,
      focusArea: 'Debugging & Root-Cause Analysis',
      expectedKeyPoints: ['Reproduction steps', 'Observability/logs', 'Prevention'],
    },
    {
      question: `How do you ensure reliability, security, and maintainability when scaling ${roleTitle} work for real users?`,
      focusArea: 'Reliability & Best Practices',
      expectedKeyPoints: ['Validation & auth', 'Caching/rate limits', 'Monitoring'],
    },
    {
      question: `If you had to explain a complex ${roleTitle} trade-off to a non-technical stakeholder, how would you frame it?`,
      focusArea: 'Communication & Product Thinking',
      expectedKeyPoints: ['Business impact', 'Clear analogy', 'Risk vs speed'],
    },
    {
      question: `What metrics would you track in the first week after shipping a ${roleTitle} project?`,
      focusArea: 'Metrics & Ownership',
      expectedKeyPoints: ['Latency/error rate', 'User activation', 'Cost efficiency'],
    },
  ];
  return pool.slice(0, Math.min(5, Math.max(1, Number(questionCount) || 3)));
}

export function buildDemoInterviewEvaluation({ question, answerText }) {
  const wordCount = String(answerText || '').trim().split(/\s+/).filter(Boolean).length;
  const score = wordCount >= 35 ? 9 : wordCount >= 18 ? 8 : wordCount >= 8 ? 7 : 5;
  return {
    isDemo: true,
    score,
    strengths:
      wordCount >= 15
        ? 'Clear, structured explanation with relevant practical detail.'
        : 'Concise response that addresses the main prompt directly.',
    improvements:
      wordCount >= 25
        ? 'Add one concrete metric or failure-mode trade-off to make your answer stand out.'
        : 'Expand with a concrete example, trade-offs, and how you would verify the result.',
    sampleAnswer: `In a ${question.focusArea || 'production'} scenario, I start by clarifying constraints and failure modes, pick the simplest reliable design, and validate it with metrics and automated tests.`,
  };
}

export function buildDemoAdaptiveFollowUp({ roleTitle, answerText, score, turnNumber }) {
  const lower = String(answerText || '').toLowerCase();
  const matchedKeyword = ['cache', 'redis', 'database', 'sql', 'rate', 'api', 'react', 'python', 'scale', 'test'].find(
    (kw) => lower.includes(kw)
  );

  if (matchedKeyword) {
    return {
      question:
        score >= 8
          ? `You mentioned "${matchedKeyword}" — how would that behave under a 10x traffic spike or partial node failure in ${roleTitle}?`
          : `You brought up "${matchedKeyword}" — can you walk me through a concrete failure case and how you'd debug it in ${roleTitle}?`,
      focusArea: `Deep-Dive: ${matchedKeyword.toUpperCase()}`,
      expectedKeyPoints: ['Failure mode', 'Trade-offs', 'Monitoring & recovery'],
      adaptiveReason: `Follow-up generated from your mention of "${matchedKeyword}" (score ${score}/10).`,
    };
  }

  return {
    question:
      score >= 8
        ? `Strong answer! Taking ${roleTitle} one level deeper (Round ${turnNumber + 1}): what bottleneck would appear first at 100x scale and how would you redesign it?`
        : `Let's dig a bit deeper (Round ${turnNumber + 1}): could you give a concrete step-by-step example for ${roleTitle} and how you'd test edge cases?`,
    focusArea: score >= 8 ? 'Scalability & Trade-offs' : 'Concrete Execution',
    expectedKeyPoints: ['Constraints', 'Concrete example', 'Edge cases'],
    adaptiveReason: `Adapted to your Round ${turnNumber} score (${score}/10).`,
  };
}
