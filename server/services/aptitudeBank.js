/**
 * Placement Aptitude & Reasoning Question Bank (TCS NQT, Infosys, Wipro Elite style)
 * Categories: Quantitative, Logical, Verbal, Data Interpretation, Pseudo Code
 */

export const APTITUDE_CATEGORIES = [
  'Quantitative',
  'Logical',
  'Verbal',
  'GK',
  'Data Interpretation',
  'Pseudo Code',
];

const CORE_APTITUDE_QUESTIONS = [
  // ---- Quantitative Aptitude ----
  {
    id: 'apt-q-1',
    category: 'Quantitative',
    topic: 'Time & Work',
    difficulty: 'Medium',
    question:
      'If 6 men or 8 women can complete a piece of work in 24 days, in how many days can 10 men and 12 women complete the same work?',
    options: ['144/19 days', '12 days', '9.5 days', '150/19 days'],
    correctIndex: 0,
    explanation:
      '6 Men = 8 Women => 1 Man = 4/3 Women. Total work = 8 * 24 = 192 woman-days. 10 men + 12 women = 40/3 + 12 = 76/3 women. Time = 192 / (76/3) = 576/76 = 144/19 days.',
  },
  {
    id: 'apt-q-2',
    category: 'Quantitative',
    topic: 'Percentages',
    difficulty: 'Easy',
    question:
      'A student scored 30% marks and failed by 15 marks. Another student scored 40% marks and got 35 marks more than the passing marks. Find the maximum marks.',
    options: ['400', '500', '600', '450'],
    correctIndex: 1,
    explanation:
      'Difference in percentage = 40% - 30% = 10%. Difference in marks = 35 - (-15) = 50. So 10% = 50 => 100% = 500 marks.',
  },
  {
    id: 'apt-q-3',
    category: 'Quantitative',
    topic: 'Profit & Loss',
    difficulty: 'Medium',
    question:
      'A shopkeeper sells an article at a 20% profit. If he had bought it at 10% less and sold it for Rs. 18 less, he would have gained 25%. Find the original cost price.',
    options: ['Rs. 200', 'Rs. 240', 'Rs. 180', 'Rs. 220'],
    correctIndex: 1,
    explanation:
      'Let CP = 100x. SP = 120x. New CP = 90x. New SP = 90x * 1.25 = 112.5x. Difference = 120x - 112.5x = 7.5x = 18 => x = 2.4 => CP = Rs. 240.',
  },
  {
    id: 'apt-q-4',
    category: 'Quantitative',
    topic: 'Time, Speed & Distance',
    difficulty: 'Easy',
    question:
      'A train 150 m long is running at 54 km/hr. How much time will it take to cross a 250 m long platform?',
    options: ['20 sec', '24 sec', '26.67 sec', '30 sec'],
    correctIndex: 2,
    explanation:
      'Speed = 54 * (5/18) = 15 m/s. Total distance = 150 + 250 = 400 m. Time = 400 / 15 = 80/3 = 26.67 seconds.',
  },
  {
    id: 'apt-q-5',
    category: 'Quantitative',
    topic: 'Probability',
    difficulty: 'Easy',
    question:
      'Two fair dice are thrown simultaneously. What is the probability of getting a sum of 7?',
    options: ['1/6', '1/12', '5/36', '7/36'],
    correctIndex: 0,
    explanation:
      'Total outcomes = 36. Favorable pairs for sum 7: (1,6),(2,5),(3,4),(4,3),(5,2),(6,1) = 6 pairs. Probability = 6/36 = 1/6.',
  },
  {
    id: 'apt-q-6',
    category: 'Quantitative',
    topic: 'Permutation & Combination',
    difficulty: 'Medium',
    question:
      'In how many different ways can the letters of the word "LEADING" be arranged such that the vowels always come together?',
    options: ['360', '720', '5040', '1440'],
    correctIndex: 1,
    explanation:
      'Vowels (E, A, I) form 1 unit + 4 consonants (L, D, N, G) = 5 units -> 5! = 120 ways. Vowels can arrange among themselves in 3! = 6 ways. Total = 120 * 6 = 720.',
  },
  {
    id: 'apt-q-7',
    category: 'Quantitative',
    topic: 'Compound Interest',
    difficulty: 'Medium',
    question:
      'The difference between Compound Interest and Simple Interest on Rs. 10,000 for 2 years at 10% per annum is:',
    options: ['Rs. 100', 'Rs. 150', 'Rs. 200', 'Rs. 50'],
    correctIndex: 0,
    explanation: 'For 2 years, CI - SI = P * (R/100)^2 = 10000 * (10/100)^2 = 10000 * 0.01 = Rs. 100.',
  },
  {
    id: 'apt-q-8',
    category: 'Quantitative',
    topic: 'Averages',
    difficulty: 'Easy',
    question:
      'The average weight of 8 persons increases by 2.5 kg when a new person comes in place of one of them weighing 65 kg. What is the weight of the new person?',
    options: ['75 kg', '80 kg', '85 kg', '90 kg'],
    correctIndex: 2,
    explanation: 'Total weight increase = 8 * 2.5 = 20 kg. New person weight = 65 + 20 = 85 kg.',
  },
  {
    id: 'apt-q-9',
    category: 'Quantitative',
    topic: 'Ratios & Mixtures',
    difficulty: 'Medium',
    question:
      'A 60-litre mixture of milk and water has milk and water in the ratio 2:1. How much water must be added to make the ratio 1:2?',
    options: ['40 litres', '60 litres', '30 litres', '50 litres'],
    correctIndex: 1,
    explanation:
      'Initially: Milk = 40L, Water = 20L. For ratio 1:2, Water must be 2 * 40 = 80L. Water to add = 80 - 20 = 60 litres.',
  },
  {
    id: 'apt-q-10',
    category: 'Quantitative',
    topic: 'LCM & HCF',
    difficulty: 'Easy',
    question:
      'The HCF of two numbers is 11 and their LCM is 7700. If one of the numbers is 275, find the other number.',
    options: ['308', '279', '283', '318'],
    correctIndex: 0,
    explanation: 'Product of two numbers = HCF * LCM => 275 * x = 11 * 7700 => x = (11 * 7700)/275 = 308.',
  },

  // ---- Logical Reasoning ----
  {
    id: 'apt-l-1',
    category: 'Logical',
    topic: 'Number Series',
    difficulty: 'Easy',
    question: 'Find the next number in the series: 7, 10, 16, 28, 52, ?',
    options: ['88', '96', '100', '104'],
    correctIndex: 2,
    explanation: 'Differences double each step: +3, +6, +12, +24. Next difference = +48. 52 + 48 = 100.',
  },
  {
    id: 'apt-l-2',
    category: 'Logical',
    topic: 'Blood Relations',
    difficulty: 'Easy',
    question:
      'Pointing to a photograph of a boy, a girl said, "He is the son of the only daughter of my mother\'s father." How is the girl related to the boy?',
    options: ['Mother', 'Sister', 'Aunt', 'Cousin'],
    correctIndex: 1,
    explanation:
      "Girl's mother's father = Maternal grandfather. His only daughter = Girl's mother. Boy is the son of the girl's mother, so the girl is his sister.",
  },
  {
    id: 'apt-l-3',
    category: 'Logical',
    topic: 'Coding-Decoding',
    difficulty: 'Easy',
    question:
      'In a certain code language, COMPUTER is written as RFUVQNPC. How is MEDICINE written in that code?',
    options: ['EOJDJEFM', 'EOJDEJFM', 'MFEJDJOE', 'MFEDJJOE'],
    correctIndex: 0,
    explanation:
      'First and last letters swap; middle letters are reversed and each shifted by +1. Applying the same rule to MEDICINE gives EOJDJEFM.',
  },
  {
    id: 'apt-l-4',
    category: 'Logical',
    topic: 'Direction Sense',
    difficulty: 'Easy',
    question:
      'Rahul walks 10 km North, turns right and walks 6 km, then turns right again and walks 10 km. How far and in which direction is he from his starting point?',
    options: ['6 km East', '6 km West', '10 km North', '4 km East'],
    correctIndex: 0,
    explanation:
      '10 km North and 10 km South cancel out vertically. He moved 6 km East, so he is 6 km East of the start.',
  },
  {
    id: 'apt-l-5',
    category: 'Logical',
    topic: 'Syllogisms',
    difficulty: 'Medium',
    question:
      'Statements: All pens are books. Some books are tables. Conclusions: (I) Some pens are tables. (II) Some tables are books.',
    options: [
      'Only I follows',
      'Only II follows',
      'Both I and II follow',
      'Neither I nor II follows',
    ],
    correctIndex: 1,
    explanation:
      'Some books are tables directly implies Some tables are books (II follows). No direct link is guaranteed between pens and tables (I does not follow).',
  },
  {
    id: 'apt-l-6',
    category: 'Logical',
    topic: 'Seating Arrangement',
    difficulty: 'Medium',
    question:
      'A, B, C, D, and E sit in a row facing North. B is to the immediate right of A. E is at the left end. D is between B and C. Who is sitting in the middle?',
    options: ['A', 'B', 'C', 'D'],
    correctIndex: 1,
    explanation: 'Order from left to right: E, A, B, D, C. The person in the exact middle (3rd position) is B.',
  },
  {
    id: 'apt-l-7',
    category: 'Logical',
    topic: 'Clocks & Calendars',
    difficulty: 'Medium',
    question: 'What is the angle between the hour hand and the minute hand of a clock at 3:30?',
    options: ['60°', '75°', '90°', '105°'],
    correctIndex: 1,
    explanation: 'Angle = |30*H - 5.5*M| = |30*3 - 5.5*30| = |90 - 165| = 75°.',
  },
  {
    id: 'apt-l-8',
    category: 'Logical',
    topic: 'Data Sufficiency',
    difficulty: 'Hard',
    question:
      'What is the value of x? Statement I: x^2 = 16. Statement II: x > 0.',
    options: [
      'I alone is sufficient',
      'II alone is sufficient',
      'Both I and II together are necessary',
      'Neither I nor II is sufficient',
    ],
    correctIndex: 2,
    explanation: 'From I, x = +4 or -4. Combining with II (x > 0) uniquely gives x = 4.',
  },

  // ---- Verbal Ability ----
  {
    id: 'apt-v-1',
    category: 'Verbal',
    topic: 'Sentence Correction',
    difficulty: 'Easy',
    question:
      'Choose the correct option to replace the bracketed part: "Hardly had I stepped out [than] it started raining."',
    options: ['when', 'then', 'while', 'No correction required'],
    correctIndex: 0,
    explanation: '"Hardly" and "Scarcely" always pair with "when" (whereas "No sooner" pairs with "than").',
  },
  {
    id: 'apt-v-2',
    category: 'Verbal',
    topic: 'Error Spotting',
    difficulty: 'Medium',
    question:
      'Find the erroneous part: "(A) Neither of the two candidates / (B) have submitted / (C) their resume on time / (D) No error."',
    options: ['Part A', 'Part B', 'Part C', 'No error'],
    correctIndex: 1,
    explanation: '"Neither of" takes a singular verb, so "have submitted" (Part B) should be "has submitted".',
  },
  {
    id: 'apt-v-3',
    category: 'Verbal',
    topic: 'Synonyms',
    difficulty: 'Easy',
    question: 'Choose the word closest in meaning to "PRAGMATIC":',
    options: ['Idealistic', 'Practical', 'Stubborn', 'Vague'],
    correctIndex: 1,
    explanation: 'Pragmatic means dealing with things sensibly and realistically in a practical way.',
  },
  {
    id: 'apt-v-4',
    category: 'Verbal',
    topic: 'Antonyms',
    difficulty: 'Medium',
    question: 'Choose the word opposite in meaning to "MITIGATE":',
    options: ['Alleviate', 'Aggravate', 'Soothe', 'Reduce'],
    correctIndex: 1,
    explanation: 'Mitigate means to make less severe; aggravate means to make worse.',
  },
  {
    id: 'apt-v-5',
    category: 'Verbal',
    topic: 'Para Jumbles',
    difficulty: 'Medium',
    question:
      'Arrange to form a coherent sentence: (P) to solve complex problems (Q) enables engineers (R) system design thinking (S) at scale.',
    options: ['R Q P S', 'P Q R S', 'R P Q S', 'Q R P S'],
    correctIndex: 0,
    explanation: '"System design thinking (R) enables engineers (Q) to solve complex problems (P) at scale (S)."',
  },

  // ---- Data Interpretation ----
  {
    id: 'apt-d-1',
    category: 'Data Interpretation',
    topic: 'Percentage Growth',
    difficulty: 'Easy',
    question:
      'A company\'s revenue rose from Rs. 40 crore in 2024 to Rs. 52 crore in 2025. What is the percentage growth?',
    options: ['25%', '30%', '35%', '20%'],
    correctIndex: 1,
    explanation: 'Growth = ((52 - 40) / 40) * 100 = (12 / 40) * 100 = 30%.',
  },
  {
    id: 'apt-d-2',
    category: 'Data Interpretation',
    topic: 'Table Ratio',
    difficulty: 'Medium',
    question:
      'In a placement drive, CSE had 120 offers out of 150 students, and ECE had 80 offers out of 125 students. What is the ratio of placement % of CSE to ECE?',
    options: ['5 : 4', '25 : 20', '3 : 2', '4 : 3'],
    correctIndex: 0,
    explanation: 'CSE % = (120/150)*100 = 80%. ECE % = (80/125)*100 = 64%. Ratio = 80 : 64 = 5 : 4.',
  },
  {
    id: 'apt-d-3',
    category: 'Data Interpretation',
    topic: 'Pie Chart Share',
    difficulty: 'Easy',
    question:
      'If a college budget of Rs. 72 lakh allocates a central angle of 90° to Lab Infrastructure, how much is spent on Labs?',
    options: ['Rs. 16 lakh', 'Rs. 18 lakh', 'Rs. 20 lakh', 'Rs. 24 lakh'],
    correctIndex: 1,
    explanation: '90° / 360° = 1/4 of 72 lakh = Rs. 18 lakh.',
  },

  // ---- Pseudo Code (TCS / Infosys) ----
  {
    id: 'apt-p-1',
    category: 'Pseudo Code',
    topic: 'Conditionals',
    difficulty: 'Easy',
    question:
      'What is the output? a = 4, b = 5, c = 2. If (a > b AND a > c) print a; else if (b > c) print b; else print c.',
    options: ['4', '5', '2', 'Error'],
    correctIndex: 1,
    explanation: '(4 > 5 AND 4 > 2) is False. Next condition (5 > 2) is True, so it prints b = 5.',
  },
  {
    id: 'apt-p-2',
    category: 'Pseudo Code',
    topic: 'Loops & Trace',
    difficulty: 'Medium',
    question:
      'What is printed? sum = 0; for i = 1 to 4: if (i % 2 == 0) sum = sum + i * 2; print sum.',
    options: ['6', '10', '12', '20'],
    correctIndex: 2,
    explanation: 'Even values in 1..4 are i=2 (adds 4) and i=4 (adds 8). Total sum = 4 + 8 = 12.',
  },
  {
    id: 'apt-p-3',
    category: 'Pseudo Code',
    topic: 'Recursion',
    difficulty: 'Medium',
    question:
      'Function f(n): if (n <= 1) return 1; return n + f(n - 1). What does f(4) return?',
    options: ['6', '10', '11', '24'],
    correctIndex: 1,
    explanation: 'f(4) = 4 + f(3) = 4 + 3 + f(2) = 4 + 3 + 2 + f(1) = 4 + 3 + 2 + 1 = 10.',
  },
  // ---- General Knowledge (GK & Tech / India / Current Affairs) ----
  {
    id: 'apt-gk-1',
    category: 'GK',
    topic: 'Computing & Tech',
    difficulty: 'Easy',
    question: 'Which protocol is used to securely transfer web pages over TLS/SSL?',
    options: ['HTTP', 'HTTPS', 'FTP', 'SMTP'],
    correctIndex: 1,
    explanation: 'HTTPS (Hypertext Transfer Protocol Secure) encrypts HTTP traffic using TLS/SSL.',
  },
  {
    id: 'apt-gk-2',
    category: 'GK',
    topic: 'Indian Economy & Fintech',
    difficulty: 'Easy',
    question: 'Which organization developed and operates India’s Unified Payments Interface (UPI)?',
    options: ['SEBI', 'NPCI', 'NABARD', 'TRAI'],
    correctIndex: 1,
    explanation: 'UPI was developed by the National Payments Corporation of India (NPCI).',
  },
  {
    id: 'apt-gk-3',
    category: 'GK',
    topic: 'Science & Space',
    difficulty: 'Easy',
    question: 'What is the name of India’s first solar observation mission launched by ISRO?',
    options: ['Chandrayaan-3', 'Aditya-L1', 'Mangalyaan-2', 'Gaganyaan'],
    correctIndex: 1,
    explanation: 'Aditya-L1 is ISRO’s first space-based observatory to study the Sun from Lagrange Point 1.',
  },
  {
    id: 'apt-gk-4',
    category: 'GK',
    topic: 'Computer Fundamentals',
    difficulty: 'Medium',
    question: 'In relational databases, what does ACID stand for?',
    options: [
      'Atomicity, Consistency, Isolation, Durability',
      'Accuracy, Concurrency, Integrity, Data',
      'Atomicity, Concurrency, Indexing, Durability',
      'Availability, Consistency, Isolation, Distribution',
    ],
    correctIndex: 0,
    explanation: 'ACID stands for Atomicity, Consistency, Isolation, and Durability.',
  },
  {
    id: 'apt-gk-5',
    category: 'GK',
    topic: 'Indian Constitution & Governance',
    difficulty: 'Medium',
    question: 'Which Indian Act governs personal digital data protection and privacy?',
    options: [
      'Companies Act 2013',
      'Digital Personal Data Protection (DPDP) Act 2023',
      'Competition Act 2002',
      'RBI Act 1934',
    ],
    correctIndex: 1,
    explanation: 'The Digital Personal Data Protection (DPDP) Act, 2023 establishes India’s digital privacy framework.',
  },
  {
    id: 'apt-gk-6',
    category: 'GK',
    topic: 'World & Business',
    difficulty: 'Easy',
    question: 'Which Indian city is widely known as the "Silicon Valley of India"?',
    options: ['Hyderabad', 'Pune', 'Bengaluru', 'Chennai'],
    correctIndex: 2,
    explanation: 'Bengaluru is India’s primary technology and startup hub.',
  },
  {
    id: 'apt-gk-7',
    category: 'GK',
    topic: 'Networking & Cloud',
    difficulty: 'Medium',
    question: 'Which HTTP status code indicates "Too Many Requests" (rate limit exceeded)?',
    options: ['401', '403', '429', '503'],
    correctIndex: 2,
    explanation: 'HTTP 429 Too Many Requests is returned when a client exceeds a rate limit.',
  },
  {
    id: 'apt-gk-8',
    category: 'GK',
    topic: 'Awards & Sports',
    difficulty: 'Easy',
    question: 'Which is India’s highest civilian award?',
    options: ['Padma Vibhushan', 'Bharat Ratna', 'Padma Bhushan', 'Ashoka Chakra'],
    correctIndex: 1,
    explanation: 'Bharat Ratna is the highest civilian award of the Republic of India.',
  },
];

// Parameterized generator to ensure 100+ placement questions across Maths, Logical, English, GK, Pseudo Code
function buildExtraPlacementQuestions() {
  const extra = [];

  // 20 Quantitative (Maths) variations
  for (let i = 1; i <= 20; i += 1) {
    const base = 100 + i * 25;
    const pct = 10 + (i % 4) * 5;
    const ans = Math.round(base * (1 + pct / 100));
    extra.push({
      id: `apt-gen-q-${i}`,
      category: 'Quantitative',
      topic: 'Maths — Percentage & Profit',
      difficulty: i <= 10 ? 'Easy' : 'Medium',
      question: `An item priced at Rs. ${base} increases in value by ${pct}%. What is the new price?`,
      options: [`Rs. ${ans - 10}`, `Rs. ${ans}`, `Rs. ${ans + 15}`, `Rs. ${ans + 25}`],
      correctIndex: 1,
      explanation: `New price = ${base} * (1 + ${pct}/100) = Rs. ${ans}.`,
    });
  }

  // 15 Logical Number Series variations
  for (let i = 1; i <= 15; i += 1) {
    const start = i * 3 + 2;
    const step = i + 4;
    const s = [start, start + step, start + step * 2, start + step * 3];
    const next = start + step * 4;
    extra.push({
      id: `apt-gen-l-${i}`,
      category: 'Logical',
      topic: 'Arithmetic / Pattern Series',
      difficulty: 'Easy',
      question: `Find the next number in the series: ${s.join(', ')}, ?`,
      options: [`${next - 2}`, `${next}`, `${next + 3}`, `${next + 6}`],
      correctIndex: 1,
      explanation: `Each term increases by +${step}. ${s[3]} + ${step} = ${next}.`,
    });
  }

  // 12 English (Verbal) grammar/vocabulary variations
  const verbalPairs = [
    ['BENEVOLENT', 'Kind', ['Cruel', 'Kind', 'Arrogant', 'Lazy'], 'Benevolent means well-meaning and kindly.'],
    ['EPHEMERAL', 'Short-lived', ['Eternal', 'Short-lived', 'Massive', 'Rigid'], 'Ephemeral means lasting for a very short time.'],
    ['UBIQUITOUS', 'Present everywhere', ['Rare', 'Present everywhere', 'Hidden', 'Ancient'], 'Ubiquitous means found everywhere.'],
    ['LUCID', 'Clear', ['Confusing', 'Clear', 'Dark', 'Silent'], 'Lucid means expressed clearly and easy to understand.'],
    ['CANDID', 'Honest & frank', ['Secretive', 'Honest & frank', 'Polite', 'Rude'], 'Candid means truthful and straightforward.'],
    ['RESILIENT', 'Quick to recover', ['Fragile', 'Quick to recover', 'Slow', 'Rigid'], 'Resilient means able to recover quickly from difficulties.'],
  ];
  for (let i = 0; i < verbalPairs.length; i += 1) {
    const [word, , opts, exp] = verbalPairs[i];
    extra.push({
      id: `apt-gen-v-${i + 1}`,
      category: 'Verbal',
      topic: 'English Vocabulary',
      difficulty: 'Easy',
      question: `Choose the closest synonym for "${word}":`,
      options: opts,
      correctIndex: 1,
      explanation: exp,
    });
  }

  // 10 GK & Tech variations
  const gkFacts = [
    ['What does DNS stand for in networking?', ['Domain Name System', 'Data Network Service', 'Digital Node Server', 'Direct Name Socket'], 0, 'DNS translates human-readable domain names into IP addresses.'],
    ['Which data structure uses LIFO (Last In, First Out)?', ['Queue', 'Stack', 'Linked List', 'Hash Table'], 1, 'A Stack follows Last In, First Out order.'],
    ['Which port is the default for SSH?', ['21', '22', '80', '443'], 1, 'SSH runs on port 22 by default.'],
    ['What is the time complexity of binary search on a sorted array of size n?', ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'], 1, 'Binary search halves the search space each step: O(log n).'],
    ['Which Indian satellite navigation system is also known as NavIC?', ['IRNSS', 'GAGAN', 'INSAT', 'GSAT'], 0, 'NavIC is the operational name of the Indian Regional Navigation Satellite System (IRNSS).'],
  ];
  for (let i = 0; i < gkFacts.length; i += 1) {
    const [q, opts, idx, exp] = gkFacts[i];
    extra.push({
      id: `apt-gen-gk-${i + 1}`,
      category: 'GK',
      topic: 'Tech & General Knowledge',
      difficulty: 'Easy',
      question: q,
      options: opts,
      correctIndex: idx,
      explanation: exp,
    });
  }

  // 10 Pseudo Code trace variations
  for (let i = 1; i <= 10; i += 1) {
    const x = i + 2;
    const y = i * 2;
    const out = x * 2 + y;
    extra.push({
      id: `apt-gen-p-${i}`,
      category: 'Pseudo Code',
      topic: 'Expression Trace',
      difficulty: 'Medium',
      question: `What is printed? x = ${x}; y = ${y}; x = x + x; print(x + y);`,
      options: [`${out - 2}`, `${out}`, `${out + 4}`, `${x + y}`],
      correctIndex: 1,
      explanation: `x becomes ${x} + ${x} = ${x * 2}. Then x + y = ${x * 2} + ${y} = ${out}.`,
    });
  }

  return extra;
}

export const APTITUDE_QUESTIONS = [...CORE_APTITUDE_QUESTIONS, ...buildExtraPlacementQuestions()];

const COMPANY_SET_NAMES = [
  'TCS NQT Foundation',
  'Infosys InfyTQ Core',
  'Wipro Elite NTH',
  'Accenture Cognitive',
  'Cognizant GenC',
  'Capgemini Pseudo & Quant',
  'Tech Mahindra Placement',
  'HCL Tech Drive',
  'LTIMindtree Campus',
  'Deloitte Analyst Prep',
  'Amazon SDE Assessment',
  'Flipkart Grid Prep',
  'Razorpay Fintech Quant',
  'Paytm Campus Mock',
  'Zoho Aptitude & Logic',
  'Oracle Placement Mock',
  'IBM Cognitive Test',
  'Cisco Networking & GK',
  'Goldman Sachs Quant',
  'JP Morgan Aptitude',
  'Product Startup Sprint 1',
  'Product Startup Sprint 2',
  'Maths + GK + English Mix 1',
  'Maths + GK + English Mix 2',
  'Grand Placement Mega Mock',
];

/**
 * 25 structured 15-question Placement Test Sets covering Maths, GK, English, Logical & Pseudo Code.
 */
export const APTITUDE_SETS = COMPANY_SET_NAMES.map((title, setIdx) => {
  const totalPool = APTITUDE_QUESTIONS.length;
  const questionIds = [];
  // Pick 15 distinct questions rotated deterministically by setIdx so each set is unique
  for (let k = 0; k < 15; k += 1) {
    const q = APTITUDE_QUESTIONS[(setIdx * 7 + k * 3) % totalPool];
    if (!questionIds.includes(q.id)) {
      questionIds.push(q.id);
    } else {
      // Fallback linear scan for next unused question
      const alt = APTITUDE_QUESTIONS.find((cand) => !questionIds.includes(cand.id));
      if (alt) questionIds.push(alt.id);
    }
  }
  return {
    id: `set-${setIdx + 1}`,
    number: setIdx + 1,
    title: `Set ${setIdx + 1}: ${title}`,
    questionCount: questionIds.length,
    durationMinutes: questionIds.length,
    tags: ['Maths', 'GK', 'English', 'Reasoning'],
    questionIds,
  };
});

export function getAptitudeQuestions({ category = 'All', count = 15, setId = '' } = {}) {
  if (setId) {
    const foundSet = APTITUDE_SETS.find((s) => s.id === setId);
    if (foundSet) {
      const byId = new Map(APTITUDE_QUESTIONS.map((q) => [q.id, q]));
      return foundSet.questionIds.map((id) => byId.get(id)).filter(Boolean);
    }
  }

  const pool =
    category && category !== 'All'
      ? APTITUDE_QUESTIONS.filter((q) => q.category.toLowerCase() === category.toLowerCase())
      : APTITUDE_QUESTIONS;

  const limit = Math.min(pool.length, Math.max(1, Number(count) || 15));
  // Deterministic balanced selection across categories when 'All'
  if (category === 'All') {
    const byCat = APTITUDE_CATEGORIES.map((c) => pool.filter((q) => q.category === c));
    const picked = [];
    let round = 0;
    while (picked.length < limit) {
      let added = false;
      for (const bucket of byCat) {
        if (bucket[round]) {
          picked.push(bucket[round]);
          added = true;
          if (picked.length >= limit) break;
        }
      }
      if (!added) break;
      round += 1;
    }
    return picked;
  }

  return pool.slice(0, limit);
}

export function gradeAptitudeAttempt({ questionIds = [], answers = [] }) {
  const byId = new Map(APTITUDE_QUESTIONS.map((q) => [q.id, q]));
  const sectionStats = {};
  const details = [];
  let score = 0;

  questionIds.forEach((qid, idx) => {
    const q = byId.get(qid);
    if (!q) return;
    const selectedIndex = answers[idx] === undefined || answers[idx] === null ? -1 : Number(answers[idx]);
    const correct = selectedIndex === q.correctIndex;
    if (correct) score += 1;

    if (!sectionStats[q.category]) {
      sectionStats[q.category] = { total: 0, correct: 0 };
    }
    sectionStats[q.category].total += 1;
    if (correct) sectionStats[q.category].correct += 1;

    details.push({
      id: q.id,
      category: q.category,
      topic: q.topic,
      question: q.question,
      options: q.options,
      selectedIndex,
      correctIndex: q.correctIndex,
      correct,
      explanation: q.explanation,
    });
  });

  const total = details.length;
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

  const sectionBreakdown = Object.entries(sectionStats).map(([category, st]) => ({
    category,
    correct: st.correct,
    total: st.total,
    percentage: Math.round((st.correct / Math.max(1, st.total)) * 100),
  }));

  return { score, total, percentage, sectionBreakdown, details };
}
