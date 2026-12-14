import type { DatabaseSync } from 'node:sqlite';

const MALE_FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan',
  'Krishna', 'Ishaan', 'Shaurya', 'Atharv', 'Advik', 'Pranav', 'Kabir', 'Rohan',
  'Siddharth', 'Yash', 'Karan', 'Devansh', 'Tanmay', 'Manav', 'Harshvardhan', 'Nikhil',
  'Omkar', 'Parth', 'Rishabh', 'Samarth', 'Tejas', 'Uday', 'Varun', 'Aryan',
  'Bhavesh', 'Chirag', 'Darshan', 'Eklavya', 'Gaurav', 'Hemant', 'Jayesh', 'Kunal',
  'Lakshya', 'Mihir', 'Naman', 'Ojas', 'Piyush', 'Raghav', 'Sahil', 'Tushar',
  'Utkarsh', 'Vedant', 'Yuvraj', 'Anirudh', 'Dev', 'Dhruv', 'Hrithik', 'Kartik',
  'Mayank', 'Neeraj', 'Pratik', 'Shubham',
];

const FEMALE_FIRST_NAMES = [
  'Aadhya', 'Ananya', 'Diya', 'Pari', 'Myra', 'Aarohi', 'Anvi', 'Saanvi',
  'Prisha', 'Riya', 'Kavya', 'Navya', 'Ishita', 'Meera', 'Nandini', 'Tanvi',
  'Shruti', 'Sneha', 'Pooja', 'Neha', 'Kriti', 'Divya', 'Aditi', 'Bhavna',
  'Chhavi', 'Damini', 'Ekta', 'Gargi', 'Harshita', 'Janhavi', 'Khushi', 'Lavanya',
  'Mansi', 'Nidhi', 'Ojaswi', 'Palak', 'Radhika', 'Sakshi', 'Tanya', 'Urvi',
  'Vaishnavi', 'Yashika', 'Zoya', 'Akshita', 'Bhumika', 'Charvi', 'Devika', 'Esha',
  'Gunjan', 'Himani', 'Ira', 'Kajal', 'Mahima', 'Niharika', 'Payal', 'Roshni',
  'Sanjana', 'Trisha', 'Unnati', 'Vidhi',
];

const SURNAMES = [
  'Sharma', 'Verma', 'Patel', 'Patidar', 'Kulkarni', 'Deshmukh', 'Tiwari', 'Chouhan',
  'Rathore', 'Dubey', 'Agrawal', 'Joshi', 'Nair', 'Gupta', 'Solanki', 'Thakur',
  'Kushwah', 'Mahajan', 'Pawar', 'Bhawsar', 'Mandloi', 'Raghuwanshi', 'Suryavanshi', 'Jaiswal',
  'Soni', 'Malviya', 'Shrivastava', 'Saxena', 'Pandey', 'Shukla', 'Tripathi', 'Mishra',
  'Rajput', 'Tomar', 'Parmar', 'Bundela', 'Sisodia', 'Yadav', 'Ahirwar', 'Bairagi',
  'Gehlot', 'Choudhary', 'Pareek', 'Jain', 'Goyal', 'Maheshwari', 'Khatri', 'Chouksey',
];

const FATHER_FIRST_NAMES = [
  'Vikram', 'Rajendra', 'Suresh', 'Mahesh', 'Ramesh', 'Dinesh', 'Prakash', 'Santosh',
  'Ashok', 'Anil', 'Sunil', 'Manoj', 'Pankaj', 'Deepak', 'Sanjay', 'Vijay',
  'Vinod', 'Mukesh', 'Nitin', 'Kamlesh', 'Harish', 'Girish', 'Kailash', 'Mohan',
  'Narendra', 'Yogesh', 'Rakesh', 'Alok', 'Hemant', 'Satish', 'Subhash', 'Ravindra',
];

const MOTHER_FIRST_NAMES = [
  'Sunita', 'Kavita', 'Anita', 'Savita', 'Rekha', 'Meena', 'Seema', 'Neeta',
  'Geeta', 'Smita', 'Pooja', 'Neha', 'Archana', 'Vandana', 'Kiran', 'Jyoti',
  'Priya', 'Shobha', 'Usha', 'Asha', 'Bharti', 'Madhu', 'Ritu', 'Suman',
  'Lata', 'Mamta', 'Sarita', 'Kalpana', 'Nandini', 'Anjali', 'Deepa', 'Sadhna',
];

const DEMO_TEACHER_NAMES_50 = [
  'Dr. Alok Saxena', 'Mrs. Deepika Choubey', 'Mr. Harishankar Mishra', 'Ms. Pallavi Shrivastava', 'Prof. Nitin Raghuwanshi',
  'Mrs. Kalpana Patidar', 'Mr. Devendra Solanki', 'Ms. Ritu Agrawal', 'Mr. Yogeshwar Kulkarni', 'Mrs. Vandana Deshmukh',
  'Mr. Sudhir Mahajan', 'Ms. Swati Tiwari', 'Dr. Pramod Pandey', 'Mrs. Bhavna Rathore', 'Mr. Gaurav Soni',
  'Ms. Kritika Mandloi', 'Mr. Ashutosh Shukla', 'Mrs. Shobha Jaiswal', 'Mr. Tarun Yadav', 'Ms. Pooja Maheshwari',
  'Mr. Ravindra Pawar', 'Mrs. Sarita Malviya', 'Dr. Pankaj Tripathi', 'Ms. Namrata Joshi', 'Mr. Lokesh Choudhary',
  'Mrs. Rashmi Bundela', 'Mr. Hemant Rajput', 'Ms. Snehal Bhawsar', 'Mr. Abhinav Tomar', 'Mrs. Manisha Parmar',
  'Mr. Dhiraj Sisodia', 'Ms. Anushka Jain', 'Dr. Kshitij Goyal', 'Mrs. Aparna Gupta', 'Mr. Naveen Thakur',
  'Ms. Shikha Verma', 'Mr. Sandeep Kushwah', 'Mrs. Meenakshi Sharma', 'Mr. Ritesh Khatri', 'Ms. Garima Pareek',
  'Prof. Saurabh Suryavanshi', 'Mrs. Kiran Ahirwar', 'Mr. Vivek Gehlot', 'Ms. Sakshi Bairagi', 'Mr. Rohitashwa Patel',
  'Mrs. Jyoti Dubey', 'Mr. Praveen Nair', 'Ms. Shraddha Chouksey', 'Mr. Vikramaditya Chouhan', 'Mrs. Madhulika Goyal',
];

const BLOOD_GROUPS = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-'];
const HOUSES = ['Nalanda House', 'Takshashila House', 'Vikramshila House', 'Ujjaini House'];
const CITIES = [
  'Burhanpur', 'Khandwa', 'Indore', 'Bhopal', 'Jalgaon', 'Nepanagar', 'Shahpur',
  'Khargone', 'Ujjain', 'Dewas', 'Raver', 'Bhusawal', 'Nashik', 'Pune',
];
const LOCALITIES = [
  'Shanwara Gate', 'Lalbagh Road', 'Sindhi Basti', 'Shikarpura', 'Indira Colony',
  'Mahajan Peth', 'Civil Lines', 'Pratap Pura', 'Hatnur Road', 'Bahadurpur Road',
  'Renuka Mata Colony', 'Ekta Nagar', 'Patel Nagar', 'Azad Nagar', 'Rastipura',
  'Chauk Bazaar', 'Ganpati Naka', 'Mohammadpura Enclave',
];
const MOTHER_TONGUES = ['Hindi', 'Marathi', 'Gujarati', 'Hindi', 'English', 'Sindhi'];
const CATEGORIES = ['General', 'General', 'OBC', 'General', 'OBC', 'SC', 'ST', 'General'];
const FATHER_OCCUPATIONS = [
  'Business / Textile Trader', 'Government Officer', 'Agriculture & Horticulture',
  'Private Sector Manager', 'Doctor / Healthcare', 'Civil Engineer / Architect',
  'Chartered Accountant', 'Bank Executive',
];
const MOTHER_OCCUPATIONS = [
  'Homemaker', 'School Educator', 'Entrepreneur / Boutique',
  'Healthcare / Pharmacist', 'Bank Officer', 'Software Consultant', 'Interior Designer',
];
const PREVIOUS_SCHOOLS = [
  'MVA Junior Wing', 'MVA Junior Wing', 'St. Theresa Convent School', 'Kendriya Vidyalaya Burhanpur',
  'Holy Cross Higher Secondary', 'Podar International School', 'DPS Indore', 'Sanskar Valley Academy',
];
const ALLERGIES = [
  'None', 'None', 'None', 'None', 'None',
  'Spectacles (Myopia)', 'Mild Dust Allergy', 'Seasonal Pollen Sensitivity',
];
const SCHOLARSHIPS = [
  'None', 'None', 'None', 'None',
  'Merit Scholarship 25%', 'Sports Excellence 50%', 'Sibling Concession 10%', 'V-MAT Topper Award',
];
const HOBBIES = [
  'Chronosphere AI & Python Lab', 'Autonomous Robotics & IoT', 'Football (MacField Turf)',
  'Basketball & Athletics', 'Classical Music & AstraNexus', 'The Art Sphere & Sketching',
  'Chess & V-MAT Olympiad', 'MVMUN & Public Speaking', 'Maharath Crafts & Design',
  'Josh Club Badminton & Fitness',
];

const CHRONO_TRACKS = [
  'AI & Machine Learning',
  'Autonomous Robotics & IoT',
  'Python & Data Science',
  'Apple iMac & Swift Coding',
  'Drone & Embedded Sensors',
  'V-MAT & Algorithmic Logic',
];

const CHRONO_PROJECTS = [
  'Smart Campus Attendance Vision Model',
  'Autonomous Line-Follower & Ultrasonic Rover',
  'Classroom Energy & Solar Telemetry Dashboard',
  'Python Quiz Engine & Flashcard Recommender',
  'Smart Polyhouse Soil Moisture IoT Controller',
  'Waste Segregation Classifier in Python',
  'Bhopal–Burhanpur Heritage AR Map App',
  'Automated Library Barcode & Inventory Tool',
];

const CHRONO_STRENGTHS = [
  'Structured Python pipeline, clear logic decomposition, confident demo delivery',
  'Accurate circuit wiring, clean calibration, collaborative lab leadership',
  'Rapid debugging skill, strong algorithmic thinking, documented test cases',
  'Creative UI prototyping, proactive experimentation, supportive peer mentoring',
];

const CHRONO_IMPROVEMENTS = [
  'Optimize loop complexity and add edge-case unit validations',
  'Document sensor calibration offsets neatly in the lab journal',
  'Focus on modular function reuse and cleaner variable naming',
  'Practice timed prototype pitching ahead of the annual STEM Expo',
];

const TEACHER_REMARK_TEMPLATES = [
  ['Academic', 'Low Priority', 'Consistently submits assignments on time and participates thoughtfully in class discussions.'],
  ['Academic', 'Medium Priority', 'Demonstrates strong analytical aptitude in STEM lab sessions and maintains 92%+ attendance.'],
  ['Conduct & Sports', 'Low Priority', 'Exemplary house spirit during morning assembly and MacField athletics practice.'],
  ['Improvement Plan', 'High Priority', 'Advised extra weekend doubt-clearing practice for upcoming Mid-Term numericals.'],
  ['Co-Curricular', 'Low Priority', 'Active contributor to AstraNexus music/arts rehearsals and MVMUN debates.'],
] as const;

const ACTIVITY_TEMPLATES = [
  ['STEM & Solar Robotics Showcase', 'Science & Robotics', 'Presented a working solar-powered telemetry prototype with live sensor readings.', '/src/assets/images/gallery_science_fair_1796037003790.jpg'],
  ['Chronosphere Apple iMac Coding Sprint', 'Technology', 'Completed multi-stage Python & logic challenges inside the Chronosphere iMac Lab.', '/src/assets/images/gallery_computer_lab_1796037004291.jpg'],
  ['Inter-House MacField Athletics & Football', 'Sports & Josh Club', 'Represented house squad in the 4x100m relay and MacField football league.', '/src/assets/images/campus_aerial_1796037002865.jpg'],
  ['V-MAT Olympiad & Debate Honour', 'Academics', 'Qualified for the regional V-MAT round and moderated the wing assembly forum.', '/src/assets/images/gallery_science_fair_1796037003790.jpg'],
] as const;

const DIVINE_HOSTEL = 'Vision Divine Hostel';
const MANTRA_HOSTEL = 'Vision Mantra Hostel';
const PETAL_HOSTEL = 'Vision Petals Hostel';
const PARADISE_HOSTEL = 'Vision Paradise Hostel';
const PASSION_HOSTEL = 'Vision Passion Hostel';
const UDAAN_HOSTEL = 'Vision Udaan Hostel';
const VISTA_HOSTEL = 'Vision Vista Hostel';

function pickHostel(grade: number, gender: 'Male' | 'Female', seed: number): string {
  if (gender === 'Female' && grade >= 6) return DIVINE_HOSTEL;
  if (grade <= 5) return MANTRA_HOSTEL;
  if (grade <= 8) return seed % 2 === 0 ? PETAL_HOSTEL : PASSION_HOSTEL;
  if (grade <= 10) return seed % 2 === 0 ? PARADISE_HOSTEL : PASSION_HOSTEL;
  return seed % 2 === 0 ? UDAAN_HOSTEL : VISTA_HOSTEL;
}

function feeForGrade(gradeNum: number): number {
  if (gradeNum <= 5) return 58500;
  if (gradeNum <= 8) return 68500;
  if (gradeNum <= 10) return 87500;
  return 96500;
}

export function seedDemoTeachersAnd60StudentsPerClass(
  db: DatabaseSync,
  hashPasswordFn: (password: string) => string,
  computeGradeFn: (pct: number) => string
): void {
  const classes = db
    .prepare(`
      SELECT c.id, c.name, c.section, c.roomNumber, c.classTeacherId, c.wingId,
             COALESCE(w.name, 'Mantra Wing') AS wingName,
             COALESCE(w.genderScope, 'Both') AS genderScope
      FROM classes c
      LEFT JOIN wings w ON w.id = c.wingId
      ORDER BY c.id ASC
    `)
    .all() as Array<{
    id: number;
    name: string;
    section: string;
    roomNumber: string;
    classTeacherId: number | null;
    wingId: number | null;
    wingName: string;
    genderScope: 'Both' | 'Boys' | 'Girls';
  }>;

  if (classes.length === 0) return;

  db.prepare(`
    UPDATE users
    SET wingId = (SELECT c.wingId FROM classes c WHERE c.id = users.assignedClassId)
    WHERE role = 'TEACHER' AND wingId IS NULL AND assignedClassId IS NOT NULL
  `).run();

  const alreadyBaseSeeded = db
    .prepare("SELECT 1 FROM audit_logs WHERE action = 'DEMO_60_PER_CLASS_SEEDED' LIMIT 1")
    .get();

  const nowIso = new Date().toISOString();
  const teacherPassHashPool = Array.from({ length: 10 }, () => hashPasswordFn('Teacher@123'));
  const studentPassHashPool = Array.from({ length: 12 }, () => hashPasswordFn('Student@123'));

  if (!alreadyBaseSeeded) {
    db.exec('BEGIN TRANSACTION');
    try {
      // 1. Activate demo passwords for existing unassigned teachers and sync their class teacher link
      const existingTeachers = db
        .prepare("SELECT id, username, fullName, passwordHash, assignedClassId, designation FROM users WHERE role = 'TEACHER' ORDER BY id ASC")
        .all() as Array<{
        id: number;
        username: string;
        fullName: string;
        passwordHash: string;
        assignedClassId: number | null;
        designation: string;
      }>;

      const assignedClassIds = new Set<number>();
      const updateTeacherUser = db.prepare(
        "UPDATE users SET passwordHash = ?, assignedClassId = ?, wingId = ?, designation = ?, mustChangePassword = 0, status = 'ACTIVE' WHERE id = ?"
      );
      const updateClassTeacher = db.prepare('UPDATE classes SET classTeacherId = ? WHERE id = ?');

      existingTeachers.forEach((t, idx) => {
        let targetCls = classes.find((c) => c.id === t.assignedClassId);
        if (!targetCls) {
          targetCls = classes.find((c) => !c.classTeacherId && !assignedClassIds.has(c.id)) || classes[idx % classes.length];
        }
        assignedClassIds.add(targetCls.id);
        const nextHash =
          t.passwordHash && t.passwordHash !== 'UNASSIGNED' && t.passwordHash !== ''
            ? t.passwordHash
            : teacherPassHashPool[idx % teacherPassHashPool.length];
        const nextDesig = t.designation || `Homeroom Teacher · ${targetCls.wingName}`;
        updateTeacherUser.run(nextHash, targetCls.id, targetCls.wingId, nextDesig, t.id);
        updateClassTeacher.run(t.id, targetCls.id);
        targetCls.classTeacherId = t.id;
      });

      // 2. Create demo teachers for every class that still has no Class Teacher (TCH-11 .. TCH-60)
      let nextTeacherCodeNum = 11;
      const usedUsernames = new Set(
        (db.prepare('SELECT UPPER(username) AS u FROM users').all() as Array<{ u: string }>).map((r) => r.u)
      );
      const insertTeacherStmt = db.prepare(`
        INSERT INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, wingId, designation, status, mustChangePassword, createdAt)
        VALUES (?, 'TEACHER', ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 0, ?)
      `);

      let nameIdx = 0;
      for (const cls of classes) {
        if (cls.classTeacherId) continue;
        let code = `TCH-${String(nextTeacherCodeNum).padStart(2, '0')}`;
        while (usedUsernames.has(code.toUpperCase())) {
          nextTeacherCodeNum++;
          code = `TCH-${String(nextTeacherCodeNum).padStart(2, '0')}`;
        }
        usedUsernames.add(code.toUpperCase());
        nextTeacherCodeNum++;

        const teacherName = DEMO_TEACHER_NAMES_50[nameIdx % DEMO_TEACHER_NAMES_50.length];
        const phoneDigits = String(9826200000 + nameIdx * 1743 + cls.id * 19).slice(0, 10);
        const res = insertTeacherStmt.run(
          code,
          teacherName,
          `${code.toLowerCase()}@mvaburhanpur.com`,
          `+91 ${phoneDigits.slice(0, 5)} ${phoneDigits.slice(5)}`,
          teacherPassHashPool[nameIdx % teacherPassHashPool.length],
          cls.id,
          cls.wingId,
          `Homeroom Teacher · ${cls.wingName}`,
          nowIso
        );
        const newTeacherId = Number(res.lastInsertRowid);
        updateClassTeacher.run(newTeacherId, cls.id);
        cls.classTeacherId = newTeacherId;
        nameIdx++;
      }

      // Ensure every class has class_subjects linked to subjects + its class teacher
      const subjects = db.prepare('SELECT id FROM subjects ORDER BY id ASC').all() as Array<{ id: number }>;
      const allTeachersNow = db
        .prepare("SELECT id, assignedClassId FROM users WHERE role = 'TEACHER' ORDER BY id ASC")
        .all() as Array<{ id: number; assignedClassId: number | null }>;
      const insertAlloc = db.prepare('INSERT OR IGNORE INTO class_subjects (classId, subjectId, teacherId) VALUES (?, ?, ?)');
      if (subjects.length > 0 && allTeachersNow.length > 0) {
        for (const cls of classes) {
          subjects.forEach((subj, sIdx) => {
            const fallbackT = allTeachersNow[(cls.id + sIdx) % allTeachersNow.length].id;
            const assignedT = sIdx === 0 && cls.classTeacherId ? cls.classTeacherId : fallbackT;
            insertAlloc.run(cls.id, subj.id, assignedT);
          });
        }
      }

      // 3. Seed 60 varied students per class + student portal accounts
      const insertStudentStmt = db.prepare(`
        INSERT INTO students (
          schoolId, admissionNumber, academicSession, fullName, classId, rollNumber, dob, birthPlace,
          admissionDate, gender, bloodGroup, nationality, religion, category, motherTongue,
          stream, secondLanguage, admissionType, aadhaarMasked, apaarId, penNumber, samagraId,
          fatherName, fatherOccupation, fatherQualification, fatherPhone,
          motherName, motherOccupation, motherQualification, motherPhone,
          guardianPhone, alternatePhone, emergencyContact, guardianEmail, annualFamilyIncome,
          previousSchool, previousSchoolBoard, previousClassPassed, tcNumber, tcIssueDate, tcStatus,
          address, city, district, state, pinCode, permanentAddress,
          studentMode, hostelName, transportRoute, ewsScholarship, medicalNotes, allergies,
          heightCm, weightKg, documentsVerified, avgScore, attendanceRate, portalEnabled
        ) VALUES (
          ?, ?, '2026-2027', ?, ?, ?, ?, ?,
          ?, ?, ?, 'Indian', 'Hindu', ?, ?,
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, 'CBSE', ?, ?, ?, ?,
          ?, ?, ?, 'Madhya Pradesh', '450331', ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, 1
        )
      `);

      const insertStudentUserStmt = db.prepare(`
        INSERT OR IGNORE INTO users (
          username, role, fullName, email, phone, passwordHash, assignedClassId, wingId, designation, status, mustChangePassword, createdAt
        ) VALUES (?, 'STUDENT', ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 0, ?)
      `);

      const existingSchoolIds = new Set(
        (db.prepare('SELECT UPPER(schoolId) AS sid FROM students').all() as Array<{ sid: string }>).map((r) => r.sid)
      );

      const QUALIFICATIONS = ['B.Com', 'B.Tech', 'M.A.', 'B.Sc', 'MBA', 'M.Sc', 'MBBS', 'Graduate'];
      const INCOMES = ['₹6–10 LPA', '₹10–15 LPA', '₹15–22 LPA', '₹22–35 LPA', '₹5–8 LPA'];
      const STREAMS_SENIOR = ['PCM (Science)', 'PCB (Medical)', 'Commerce', 'Humanities'];
      const SECOND_LANGS = ['Hindi', 'Sanskrit', 'French', 'Information Technology'];

      let totalCreatedStudents = 0;

      for (const cls of classes) {
        const gradeNum = parseInt(cls.name.replace(/\D+/g, ''), 10) || 1;
        const secUpper = cls.section.trim().toUpperCase();
        const gradePad = String(gradeNum).padStart(2, '0');

        const existingInClass = db
          .prepare('SELECT id, schoolId, rollNumber FROM students WHERE classId = ? ORDER BY rollNumber ASC')
          .all(cls.id) as Array<{ id: number; schoolId: string; rollNumber: number }>;
        const usedRolls = new Set(existingInClass.map((s) => s.rollNumber));

        let rollCandidate = 1;
        for (let slot = existingInClass.length; slot < 60; slot++) {
          while (usedRolls.has(rollCandidate)) {
            rollCandidate++;
          }
          const roll = rollCandidate;
          usedRolls.add(roll);
          rollCandidate++;

          const rollPad = String(roll).padStart(3, '0');
          let schoolId = `STU-${gradePad}${secUpper}-${rollPad}`;
          while (existingSchoolIds.has(schoolId.toUpperCase()) || usedUsernames.has(schoolId.toUpperCase())) {
            schoolId = `STU-${gradePad}${secUpper}-${rollPad}X`;
          }
          existingSchoolIds.add(schoolId.toUpperCase());
          usedUsernames.add(schoolId.toUpperCase());

          const seed = cls.id * 131 + roll * 37 + gradeNum * 17;
          const gender: 'Male' | 'Female' =
            cls.genderScope === 'Girls'
              ? 'Female'
              : cls.genderScope === 'Boys'
              ? 'Male'
              : (roll + cls.id) % 2 === 0
              ? 'Female'
              : 'Male';

          const firstPool = gender === 'Female' ? FEMALE_FIRST_NAMES : MALE_FIRST_NAMES;
          const firstName = firstPool[(roll * 7 + cls.id * 3) % firstPool.length];
          const surname = SURNAMES[(roll * 5 + cls.id * 11) % SURNAMES.length];
          const fullName = `${firstName} ${surname}`;

          const fatherFirst = FATHER_FIRST_NAMES[(seed * 3 + roll) % FATHER_FIRST_NAMES.length];
          const motherFirst = MOTHER_FIRST_NAMES[(seed * 5 + cls.id) % MOTHER_FIRST_NAMES.length];
          const fatherName = `Mr. ${fatherFirst} ${surname}`;
          const motherName = `Mrs. ${motherFirst} ${surname}`;

          const fatherDigits = String(9826000000 + ((seed * 73 + roll * 19) % 89999999)).padStart(10, '9');
          const motherDigits = String(9755000000 + ((seed * 59 + roll * 23) % 89999999)).padStart(10, '9');
          const fatherPhone = `+91 ${fatherDigits.slice(0, 5)} ${fatherDigits.slice(5)}`;
          const motherPhone = `+91 ${motherDigits.slice(0, 5)} ${motherDigits.slice(5)}`;
          const guardianEmail = `${fatherFirst.toLowerCase()}.${surname.toLowerCase()}.${gradePad}${secUpper.toLowerCase()}${roll}@family.mvaburhanpur.com`;

          const birthYear = 2026 - (5 + gradeNum);
          const birthMonth = String(((seed + roll) % 12) + 1).padStart(2, '0');
          const birthDay = String(((seed * 3 + roll) % 28) + 1).padStart(2, '0');
          const dob = `${birthYear}-${birthMonth}-${birthDay}`;

          const city = CITIES[(seed + roll * 2) % CITIES.length];
          const locality = LOCALITIES[(seed * 3 + roll) % LOCALITIES.length];
          const houseNo = 10 + ((seed * 7 + roll * 13) % 340);
          const address = `${houseNo}, ${locality}, ${city}`;
          const permanentAddress = `${houseNo}, ${locality}, ${city}, Madhya Pradesh - 450331`;

          const prevSchool = PREVIOUS_SCHOOLS[(seed + roll) % PREVIOUS_SCHOOLS.length];
          const isTransfer = prevSchool !== 'MVA Junior Wing';
          const admissionYear = 2026 - Math.min(4, (gradeNum + roll) % 5);
          const admissionMonth = String(((roll + 2) % 4) + 4).padStart(2, '0');
          const admissionDay = String(((roll * 3) % 26) + 1).padStart(2, '0');
          const admissionDate = `${admissionYear}-${admissionMonth}-${admissionDay}`;
          const admSeq = String(cls.id * 100 + roll).padStart(5, '0');
          const admissionNumber = `MVA-ADM-${admissionYear}-${admSeq}`;
          const tcNumber = isTransfer ? `TC/${admissionYear}/${String(1000 + ((seed * 13) % 8999))}` : '';
          const tcIssueDate = isTransfer ? `${admissionYear}-03-25` : '';
          const tcStatus = isTransfer ? 'Submitted & Verified' : 'Internal Promotion';
          const admissionType = isTransfer ? 'Transfer / Migration' : 'Regular Admission';
          const prevClassPassed = gradeNum > 1 ? `Class ${gradeNum - 1}` : 'UKG / Pre-Primary';

          const isHostel = gradeNum >= 5 && (seed + roll) % 5 < 2;
          const studentMode = isHostel ? 'Hostel Boarder' : 'Day Scholar';
          const hostelName = isHostel ? pickHostel(gradeNum, gender, seed) : 'None (Day Scholar)';
          const transportRoute = isHostel
            ? 'Campus Hostel Resident'
            : `Route ${String(((seed + roll) % 12) + 1).padStart(2, '0')} - ${locality}`;

          const aadhaarMasked = `XXXX-XXXX-${String(1000 + ((seed * 17 + roll * 97) % 8999))}`;
          const apaarId = `94${String(1000000000 + ((seed * 7919 + roll * 101) % 8999999999)).padStart(10, '0')}`;
          const penNumber = `2348${String(1000000 + ((seed * 3571 + roll * 53) % 8999999)).padStart(7, '0')}`;
          const samagraId = `14${String(1000000 + ((seed * 2903 + roll * 41) % 8999999)).padStart(7, '0')}`;

          const bloodGroup = BLOOD_GROUPS[(seed + roll) % BLOOD_GROUPS.length];
          const house = HOUSES[(roll - 1 + cls.id) % HOUSES.length];
          const motherTongue = MOTHER_TONGUES[(seed + roll) % MOTHER_TONGUES.length];
          const category = CATEGORIES[(seed + roll) % CATEGORIES.length];
          const stream = gradeNum >= 11 ? STREAMS_SENIOR[(seed + roll) % STREAMS_SENIOR.length] : 'General';
          const secondLanguage = SECOND_LANGS[(seed + roll) % SECOND_LANGS.length];
          const fatherOcc = FATHER_OCCUPATIONS[(seed + roll) % FATHER_OCCUPATIONS.length];
          const motherOcc = MOTHER_OCCUPATIONS[(seed * 2 + roll) % MOTHER_OCCUPATIONS.length];
          const fatherQual = QUALIFICATIONS[(seed + roll) % QUALIFICATIONS.length];
          const motherQual = QUALIFICATIONS[(seed * 3 + roll) % QUALIFICATIONS.length];
          const income = INCOMES[(seed + roll) % INCOMES.length];
          const allergy = ALLERGIES[(seed + roll * 5) % ALLERGIES.length];
          const scholarship = SCHOLARSHIPS[(seed * 3 + roll) % SCHOLARSHIPS.length];
          const hobby = HOBBIES[(seed + roll * 3) % HOBBIES.length];
          const heightCm = String(110 + gradeNum * 5 + ((seed + roll) % 11));
          const weightKg = String(20 + gradeNum * 3 + ((seed + roll) % 10));
          const avgScore = Number((64 + ((seed * 13 + roll * 7) % 33) + ((roll % 10) * 0.1)).toFixed(1));
          const attendanceRate = Number((82 + ((seed * 7 + roll * 5) % 17) + ((roll % 9) * 0.1)).toFixed(1));
          const docs = isTransfer
            ? 'Birth Certificate, Previous TC, Marksheet, Aadhaar Card, Samagra ID, Photos'
            : 'Birth Certificate, Aadhaar Card, Samagra ID, Photos';
          const medicalNotes = `${house} · Hobby: ${hobby}${allergy === 'None' ? ' · Fit' : ` · Care: ${allergy}`}`;

          insertStudentStmt.run(
            schoolId,
            admissionNumber,
            fullName,
            cls.id,
            roll,
            dob,
            city,
            admissionDate,
            gender,
            bloodGroup,
            category,
            motherTongue,
            stream,
            secondLanguage,
            admissionType,
            aadhaarMasked,
            apaarId,
            penNumber,
            samagraId,
            fatherName,
            fatherOcc,
            fatherQual,
            fatherPhone,
            motherName,
            motherOcc,
            motherQual,
            motherPhone,
            fatherPhone,
            motherPhone,
            motherPhone,
            guardianEmail,
            income,
            prevSchool,
            prevClassPassed,
            tcNumber,
            tcIssueDate,
            tcStatus,
            address,
            city,
            city === 'Burhanpur' || city === 'Nepanagar' || city === 'Shahpur' ? 'Burhanpur' : city,
            permanentAddress,
            studentMode,
            hostelName,
            transportRoute,
            scholarship,
            medicalNotes,
            allergy,
            heightCm,
            weightKg,
            docs,
            avgScore,
            attendanceRate
          );

          insertStudentUserStmt.run(
            schoolId,
            fullName,
            `${schoolId.toLowerCase()}@student.mvaburhanpur.com`,
            fatherPhone,
            studentPassHashPool[totalCreatedStudents % studentPassHashPool.length],
            cls.id,
            cls.wingId,
            `Student · ${cls.name} - ${secUpper}`,
            nowIso
          );

          totalCreatedStudents++;
        }
      }

      db.prepare(`
        INSERT INTO audit_logs (actorUsername, actorRole, action, target, details, createdAt)
        VALUES ('System', 'ADMIN', 'DEMO_60_PER_CLASS_SEEDED', '60 Classes · 60 Teachers · 3,600 Students', ?, ?)
      `).run(
        `Provisioned all 60 classes with dedicated Class Teachers (TCH-01..TCH-60) and 60 students per class (${totalCreatedStudents} new student profiles + portal accounts).`,
        nowIso
      );

      db.exec('COMMIT');
      console.log(`[MVA DB] Provisioned 60 homeroom teachers & 60 students per class (${totalCreatedStudents} demo students added).`);
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('[MVA DB] Demo seeder error:', err);
      throw err;
    }
  }

  // V2: Comprehensive multi-section demo seeding across ALL 60 classes, ALL 3,600 students, and ALL staff
  seedComprehensiveDemoDataV2(db, hashPasswordFn, computeGradeFn, nowIso);
}

function seedComprehensiveDemoDataV2(
  db: DatabaseSync,
  hashPasswordFn: (password: string) => string,
  computeGradeFn: (pct: number) => string,
  nowIso: string
): void {
  const alreadyV2 = db
    .prepare("SELECT 1 FROM audit_logs WHERE action = 'DEMO_ALL_SECTIONS_V2_SEEDED' LIMIT 1")
    .get();
  if (alreadyV2) return;

  const startMs = Date.now();
  const enrollDemoPassHash = hashPasswordFn(process.env.ENROLL_DEMO_PASSWORD || 'Enroll@123');
  const feeDemoPassHash = hashPasswordFn(process.env.FEE_DEMO_PASSWORD || 'Fee@123');

  db.exec('BEGIN TRANSACTION');
  try {
    // 1. Expand Enrollment Staff (ENR-02, ENR-03) and Fee Staff (FEE-02, FEE-03) + enrich all staff profiles
    const extraStaff: Array<{
      username: string;
      role: 'ENROLLMENT_STAFF' | 'FEE_STAFF';
      fullName: string;
      email: string;
      phone: string;
      passHash: string;
      designation: string;
      department: string;
      qualification: string;
      address: string;
      joiningDate: string;
      notes: string;
    }> = [
      {
        username: 'ENR-02',
        role: 'ENROLLMENT_STAFF',
        fullName: 'Mrs. Snehal Deshpande (Admissions Coordinator)',
        email: 'admissions.west@mvaburhanpur.com',
        phone: '+91 93025 11114',
        passHash: enrollDemoPassHash,
        designation: 'Senior Admissions Officer',
        department: 'Admissions & Student Records',
        qualification: 'M.A., PGDCA',
        address: 'MVA Admin Block · Wing A, Burhanpur',
        joiningDate: '2022-04-01',
        notes: 'Handles Classes 6–12 new admissions, APAAR/PEN verification, and parent onboarding.',
      },
      {
        username: 'ENR-03',
        role: 'ENROLLMENT_STAFF',
        fullName: 'Mr. Kamlesh Solanki (TC & Records Desk)',
        email: 'records@mvaburhanpur.com',
        phone: '+91 93025 11115',
        passHash: enrollDemoPassHash,
        designation: 'Transfer & CBSE Registration Officer',
        department: 'Admissions & Student Records',
        qualification: 'M.Com, B.Ed.',
        address: 'MVA Admin Block · Ground Desk, Burhanpur',
        joiningDate: '2020-07-10',
        notes: 'Manages Transfer Certificates, Samagra/CBSE LOC filings, and section segregation.',
      },
      {
        username: 'FEE-02',
        role: 'FEE_STAFF',
        fullName: 'Ms. Kavita Mahajan (UPI Reconciliation Officer)',
        email: 'upi.accounts@mvaburhanpur.com',
        phone: '+91 93025 11116',
        passHash: feeDemoPassHash,
        designation: 'Deputy Accounts Officer',
        department: 'Finance & Fee Ledger',
        qualification: 'M.Com, Tally & GST Certified',
        address: 'MVA Accounts Counter 2, Burhanpur',
        joiningDate: '2021-06-01',
        notes: 'Audits ICICI UPI UTR confirmations and approves hostel/transport fee invoices.',
      },
      {
        username: 'FEE-03',
        role: 'FEE_STAFF',
        fullName: 'Mr. Prakash Raghuwanshi (Hostel & Scholarship Ledger)',
        email: 'hostelfees@mvaburhanpur.com',
        phone: '+91 93025 11117',
        passHash: feeDemoPassHash,
        designation: 'Accounts & Scholarship Coordinator',
        department: 'Finance & Fee Ledger',
        qualification: 'MBA (Finance)',
        address: 'MVA Accounts Wing, Burhanpur',
        joiningDate: '2019-08-12',
        notes: 'Coordinates V-MAT scholarship waivers, sibling concessions, and hostel fee billing.',
      },
    ];

    const insertStaffStmt = db.prepare(`
      INSERT OR IGNORE INTO users (
        username, role, fullName, email, phone, passwordHash, assignedClassId, wingId,
        designation, department, qualification, address, joiningDate, notes, status, mustChangePassword, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, 'ACTIVE', 0, ?)
    `);
    for (const s of extraStaff) {
      insertStaffStmt.run(
        s.username, s.role, s.fullName, s.email, s.phone, s.passHash,
        s.designation, s.department, s.qualification, s.address, s.joiningDate, s.notes, nowIso
      );
    }

    // Enrich all existing TEACHER profiles where department/qualification/address/joiningDate are blank
    const depts = ['Mathematics', 'Sciences & Robotics', 'English Literature', 'Social Studies', 'Chronosphere AI & CS', 'Hindi & Languages'];
    const quals = ['M.Sc., B.Ed.', 'M.A., M.Ed.', 'B.Tech., B.Ed.', 'Ph.D., M.Sc.', 'M.C.A., B.Ed.', 'M.A., NET'];
    const teacherRowsAll = db
      .prepare("SELECT id, username, fullName, assignedClassId, department, qualification, address, joiningDate FROM users WHERE role = 'TEACHER' ORDER BY id ASC")
      .all() as Array<{
      id: number;
      username: string;
      fullName: string;
      assignedClassId: number | null;
      department: string;
      qualification: string;
      address: string;
      joiningDate: string;
    }>;

    const enrichTeacherStmt = db.prepare(`
      UPDATE users
      SET department = COALESCE(NULLIF(department, ''), ?),
          qualification = COALESCE(NULLIF(qualification, ''), ?),
          address = COALESCE(NULLIF(address, ''), ?),
          joiningDate = COALESCE(NULLIF(joiningDate, ''), ?),
          notes = COALESCE(NULLIF(notes, ''), ?)
      WHERE id = ?
    `);
    teacherRowsAll.forEach((t, i) => {
      enrichTeacherStmt.run(
        depts[i % depts.length],
        quals[i % quals.length],
        `${22 + ((i * 7) % 140)}, Faculty Enclave · Macro Vision Academy, Burhanpur`,
        `${2018 + (i % 7)}-0${(i % 6) + 3}-01`,
        'Class Homeroom Teacher & Chronosphere / Academic Mentor.',
        t.id
      );
    });

    // Load classes, subjects, teachers map
    const classes = db
      .prepare(`
        SELECT c.id, c.name, c.section, c.roomNumber, c.classTeacherId, c.wingId,
               COALESCE(w.name, 'Mantra Wing') AS wingName
        FROM classes c
        LEFT JOIN wings w ON w.id = c.wingId
        ORDER BY c.id ASC
      `)
      .all() as Array<{
      id: number;
      name: string;
      section: string;
      roomNumber: string;
      classTeacherId: number | null;
      wingId: number | null;
      wingName: string;
    }>;

    const subjects = db.prepare('SELECT id, name, code FROM subjects ORDER BY id ASC').all() as Array<{
      id: number;
      name: string;
      code: string;
    }>;

    const teacherById = new Map<number, { id: number; fullName: string; username: string }>();
    for (const t of teacherRowsAll) {
      teacherById.set(t.id, { id: t.id, fullName: t.fullName, username: t.username });
    }
    const fallbackTeacher = teacherRowsAll[0] || { id: 1, fullName: 'Prof. Meera Kulkarni', username: 'TCH-01' };

    const students = db
      .prepare('SELECT id, schoolId, fullName, classId, rollNumber, fatherName, fatherPhone, guardianEmail FROM students ORDER BY id ASC')
      .all() as Array<{
      id: number;
      schoolId: string;
      fullName: string;
      classId: number;
      rollNumber: number;
      fatherName: string;
      fatherPhone: string;
      guardianEmail: string;
    }>;

    const classById = new Map(classes.map((c) => [c.id, c]));
    const roll1ByClass = new Map<number, (typeof students)[number]>();
    for (const s of students) {
      if (Number(s.rollNumber) === 1 && !roll1ByClass.has(s.classId)) {
        roll1ByClass.set(s.classId, s);
      }
    }

    // 2. Ensure Exams exist for ALL 60 classes (no separate parent logins; families use Student Login)
    const existingExams = db.prepare('SELECT id, classId, title FROM exams ORDER BY id ASC').all() as Array<{
      id: number;
      classId: number | null;
      title: string;
    }>;
    const examByClass = new Map<number, number[]>();
    for (const ex of existingExams) {
      if (ex.classId) {
        const arr = examByClass.get(ex.classId) || [];
        arr.push(ex.id);
        examByClass.set(ex.classId, arr);
      }
    }
    const insertExam = db.prepare(`
      INSERT INTO exams (title, classId, subjectId, date, startTime, durationMin, roomHall, maxMarks)
      VALUES (?, ?, ?, ?, ?, ?, ?, 100)
    `);
    for (const cls of classes) {
      const existing = examByClass.get(cls.id) || [];
      if (existing.length === 0) {
        const subj1 = subjects[0]?.id ?? 1;
        const subj2 = subjects[1]?.id ?? 2;
        const r1 = insertExam.run(
          'Mid-Term Assessment 2026',
          cls.id,
          subj1,
          '2026-10-12',
          '09:00 AM',
          180,
          `${cls.wingName} · Room ${cls.roomNumber}`
        );
        const r2 = insertExam.run(
          'Term-2 Assessment 2026',
          cls.id,
          subj2,
          '2026-12-12',
          '09:00 AM',
          180,
          `${cls.wingName} · Room ${cls.roomNumber}`
        );
        examByClass.set(cls.id, [Number(r1.lastInsertRowid), Number(r2.lastInsertRowid)]);
      }
    }

    // 4. Marks for ALL 3,600 students across all 6 subjects for Exam 1 of their class
    const markedStudents = new Set(
      (db.prepare('SELECT DISTINCT studentId FROM marks').all() as Array<{ studentId: number }>).map((r) => r.studentId)
    );
    const insertMark = db.prepare(`
      INSERT OR IGNORE INTO marks (studentId, subjectId, examId, marksObtained, maxMarks, grade, remark, enteredBy, createdAt)
      VALUES (?, ?, ?, ?, 100, ?, ?, ?, ?)
    `);
    const markRemarks = [
      'Strong conceptual accuracy and neat working steps.',
      'Consistent performance across theory and practicals.',
      'Good analytical reasoning; keep revising key formulas.',
      'Exemplary problem solving and active class participation.',
    ];
    for (const st of students) {
      if (markedStudents.has(st.id)) continue;
      const cls = classById.get(st.classId);
      const exId = (examByClass.get(st.classId) || [1])[0];
      const teacherId = cls?.classTeacherId || fallbackTeacher.id;
      subjects.forEach((subj, sIdx) => {
        const score = 68 + ((st.id * 7 + subj.id * 11 + sIdx * 5) % 30);
        insertMark.run(
          st.id,
          subj.id,
          exId,
          score,
          computeGradeFn(score),
          markRemarks[(st.id + sIdx) % markRemarks.length],
          teacherId,
          nowIso
        );
      });
    }

    // 5. Attendance for ALL 3,600 students across past 8 school days (including today!)
    const attCount = (db.prepare('SELECT COUNT(*) as cnt FROM attendance').get() as { cnt: number }).cnt;
    if (attCount < 10000) {
      const insertAtt = db.prepare(`
        INSERT OR IGNORE INTO attendance (studentId, classId, date, status, note)
        VALUES (?, ?, ?, ?, ?)
      `);
      const schoolDates: string[] = [];
      const today = new Date();
      for (let d = 0; schoolDates.length < 8 && d < 20; d++) {
        const dt = new Date(today);
        dt.setDate(today.getDate() - d);
        if (dt.getDay() === 0) continue;
        schoolDates.push(dt.toISOString().slice(0, 10));
      }
      for (const st of students) {
        schoolDates.forEach((isoDate, dIdx) => {
          const mod = (st.id * 13 + dIdx * 7) % 41;
          let status = 'Present';
          let note = '';
          if (mod === 0 || mod === 21) {
            status = 'Absent';
            note = dIdx === 0 ? 'Parent leave note received' : 'Medical / family leave';
          } else if (mod === 11) {
            status = 'Late';
            note = 'Arrived 10 mins after morning assembly';
          }
          insertAtt.run(st.id, st.classId, isoDate, status, note);
        });
      }
    }

    // 6. Chronosphere Feedback for ALL 3,600 students
    const existingChronoStudents = new Set(
      (db.prepare('SELECT DISTINCT studentId FROM chronosphere_feedback').all() as Array<{ studentId: number }>).map((r) => r.studentId)
    );
    const insertChrono = db.prepare(`
      INSERT INTO chronosphere_feedback (
        studentId, teacherId, teacherName, labTrack, termLabel, projectTitle,
        technicalScore, codingRating, roboticsRating, innovationRating, proficiencyLevel,
        strengths, areasToImprove, mentorComment, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, 'Term 1 · 2026-27', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const st of students) {
      if (existingChronoStudents.has(st.id)) continue;
      const cls = classById.get(st.classId);
      const tObj = (cls?.classTeacherId && teacherById.get(cls.classTeacherId)) || fallbackTeacher;
      const seed = st.id * 19 + st.classId * 7 + st.rollNumber * 3;
      const techScore = 70 + (seed % 28);
      const codingRating = techScore >= 90 ? 5 : techScore >= 78 ? 4 : 3;
      const roboticsRating = techScore >= 88 ? 5 : techScore >= 76 ? 4 : 3;
      const innovationRating = techScore >= 92 ? 5 : techScore >= 80 ? 4 : 3;
      const proficiency = techScore >= 90 ? 'Exemplary' : techScore >= 78 ? 'Proficient' : 'Developing';
      const track = CHRONO_TRACKS[seed % CHRONO_TRACKS.length];
      const projectTitle = CHRONO_PROJECTS[seed % CHRONO_PROJECTS.length];
      const strengths = CHRONO_STRENGTHS[seed % CHRONO_STRENGTHS.length];
      const areas = CHRONO_IMPROVEMENTS[seed % CHRONO_IMPROVEMENTS.length];
      const comment = `${st.fullName.split(' ')[0]} demonstrated ${proficiency.toLowerCase()} engagement in ${track} inside the Chronosphere Lab with strong milestone completion on "${projectTitle}".`;

      insertChrono.run(
        st.id,
        tObj.id,
        tObj.fullName,
        track,
        projectTitle,
        techScore,
        codingRating,
        roboticsRating,
        innovationRating,
        proficiency,
        strengths,
        areas,
        comment,
        nowIso,
        nowIso
      );
    }

    // 7. Fees for ALL 3,600 students (Term 1 Paid + Term 2 mixed Paid / Pending Verification / Overdue / Pending)
    const existingFeeStudents = new Set(
      (db.prepare('SELECT DISTINCT studentId FROM fees').all() as Array<{ studentId: number }>).map((r) => r.studentId)
    );
    const insertFee = db.prepare(`
      INSERT INTO fees (studentId, title, category, amount, dueDate, status, receiptNumber, utrRef, paymentMethod, payerName, payerMobile, paidAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const st of students) {
      if (existingFeeStudents.has(st.id)) continue;
      const cls = classById.get(st.classId);
      const gradeNum = cls ? parseInt(cls.name.replace(/\D+/g, ''), 10) || 1 : 5;
      const termFee = feeForGrade(gradeNum);

      // Term 1 Paid
      insertFee.run(
        st.id,
        `Term 1 Tuition Fee (${cls?.name || 'Academic'})`,
        'Tuition',
        termFee,
        '2026-07-15',
        'Paid',
        `MVA-REC-2026-${String(st.id).padStart(5, '0')}`,
        `UTR26T1${String(st.id).padStart(6, '0')}`,
        'UPI Verified',
        st.fatherName,
        st.fatherPhone,
        '2026-07-12T10:15:00.000Z'
      );

      // Term 2 realistic status mix
      const slot = st.id % 20;
      if (slot < 4) {
        // Paid (20%)
        insertFee.run(
          st.id,
          'Term 2 Tuition & Chronosphere Lab Fee',
          'Tuition',
          termFee,
          '2026-12-20',
          'Paid',
          `MVA-REC-2026-T2-${String(st.id).padStart(5, '0')}`,
          `UTR26T2${String(st.id).padStart(6, '0')}`,
          'UPI Verified',
          st.fatherName,
          st.fatherPhone,
          '2026-11-28T11:20:00.000Z'
        );
      } else if (slot >= 4 && slot < 7) {
        // Pending Verification (15%)
        insertFee.run(
          st.id,
          'Term 2 Tuition & Chronosphere Lab Fee',
          'Tuition',
          termFee,
          '2026-12-20',
          'Pending Verification',
          null,
          `UTR26PV${String(st.id).padStart(6, '0')}`,
          'UPI QR Submit',
          st.fatherName,
          st.fatherPhone,
          null
        );
      } else if (slot >= 7 && slot < 9) {
        // Overdue (10%)
        insertFee.run(
          st.id,
          'Term 2 Tuition & Annual Lab Charge',
          'Annual',
          termFee,
          '2026-11-15',
          'Overdue',
          null,
          null,
          null,
          null,
          null,
          null
        );
      } else {
        // Pending (55%)
        insertFee.run(
          st.id,
          'Term 2 Tuition & Chronosphere Lab Fee',
          'Tuition',
          termFee,
          '2026-12-20',
          'Pending',
          null,
          null,
          null,
          null,
          null,
          null
        );
      }
    }

    // 8. Homework (3 per class across ALL 60 classes) & Study Notes (3 per class across ALL 60 classes)
    const hwClasses = new Set((db.prepare('SELECT DISTINCT classId FROM homework').all() as Array<{ classId: number }>).map((r) => r.classId));
    const insertHw = db.prepare(`
      INSERT INTO homework (classId, subjectId, teacherId, title, instructions, dueDate, priority, maxScore, attachmentName, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const noteClasses = new Set((db.prepare('SELECT DISTINCT classId FROM notes').all() as Array<{ classId: number }>).map((r) => r.classId));
    const insertNote = db.prepare(`
      INSERT INTO notes (classId, subjectId, teacherId, chapter, topic, summary, fileName, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const cls of classes) {
      const tObj = (cls.classTeacherId && teacherById.get(cls.classTeacherId)) || fallbackTeacher;
      const gradeTag = `${cls.name} ${cls.section}`;
      if (!hwClasses.has(cls.id) && subjects.length >= 3) {
        insertHw.run(
          cls.id, subjects[0].id, tObj.id,
          `${cls.name} Problem Solving Set · Unit 4`,
          `Complete practice exercises 1–12 for ${gradeTag} and verify solutions in class register.`,
          '2026-12-09', 'High', 25, `math_${cls.id}_set4.pdf`, nowIso
        );
        insertHw.run(
          cls.id, subjects[1].id, tObj.id,
          `${cls.name} Science Observation & Lab Journal`,
          `Record practical diagram, observations, and inference table for this week’s ${cls.wingName} activity.`,
          '2026-12-11', 'Medium', 20, `science_${cls.id}_lab.pdf`, nowIso
        );
        insertHw.run(
          cls.id, subjects[Math.min(4, subjects.length - 1)].id, tObj.id,
          `Chronosphere Python & Logic Worksheet`,
          `Implement loop exercises and upload reflection notes ahead of next Chronosphere lab slot.`,
          '2026-12-13', 'High', 30, `chrono_${cls.id}_task.py`, nowIso
        );
      }
      if (!noteClasses.has(cls.id) && subjects.length >= 3) {
        insertNote.run(
          cls.id, subjects[0].id, tObj.id,
          'Chapter 4 · Core Concepts',
          `${cls.name} Structured Formula & Concept Digest`,
          `Concise chapter revision notes curated for ${gradeTag} students with solved exemplars.`,
          `notes_math_cls_${cls.id}.pdf`, nowIso
        );
        insertNote.run(
          cls.id, subjects[1].id, tObj.id,
          'Unit 3 · Applied Science & Experiments',
          `${cls.name} Visual Summary & Experiment Guide`,
          `Key definitions, labelled diagrams, and viva-voce checkpoints for term assessments.`,
          `notes_sci_cls_${cls.id}.pdf`, nowIso
        );
        insertNote.run(
          cls.id, subjects[2].id, tObj.id,
          'Reader & Grammar Module',
          `Comprehension, Vocabulary & Writing Formats`,
          `Structured grammar rules, formal writing samples, and passage practice questions.`,
          `notes_eng_cls_${cls.id}.pdf`, nowIso
        );
      }
    }

    // 9. Timetable across ALL 60 classes (6 days x 6 periods)
    const ttClasses = new Set((db.prepare('SELECT DISTINCT classId FROM timetable').all() as Array<{ classId: number }>).map((r) => r.classId));
    const insertTt = db.prepare(`
      INSERT INTO timetable (classId, dayOfWeek, periodNo, timeSlot, subjectName, teacherName, room)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const timeSlots = [
      '08:15 – 09:00', '09:00 – 09:45', '09:45 – 10:30',
      '10:45 – 11:30', '11:30 – 12:15', '12:15 – 01:00',
    ];
    for (const cls of classes) {
      if (ttClasses.has(cls.id)) continue;
      const ct = (cls.classTeacherId && teacherById.get(cls.classTeacherId)) || fallbackTeacher;
      const roomLabel = `Room ${cls.roomNumber}`;
      const periodSpecs = [
        [subjects[0]?.name || 'Mathematics', ct.fullName, roomLabel],
        [subjects[1]?.name || 'Science & Robotics', teacherRowsAll[(cls.id + 1) % teacherRowsAll.length]?.fullName || ct.fullName, 'Science Lab'],
        [subjects[2]?.name || 'English Literature', teacherRowsAll[(cls.id + 2) % teacherRowsAll.length]?.fullName || ct.fullName, roomLabel],
        [subjects[4]?.name || 'Computer Science & AI', teacherRowsAll[(cls.id + 4) % teacherRowsAll.length]?.fullName || ct.fullName, 'Chronosphere iMac Lab'],
        [subjects[3]?.name || 'Social Studies', teacherRowsAll[(cls.id + 3) % teacherRowsAll.length]?.fullName || ct.fullName, roomLabel],
        [subjects[5]?.name || 'Hindi Sahitya', teacherRowsAll[(cls.id + 5) % teacherRowsAll.length]?.fullName || ct.fullName, roomLabel],
      ];
      days.forEach((day, dIdx) => {
        timeSlots.forEach((ts, pIdx) => {
          const rot = periodSpecs[(pIdx + dIdx) % periodSpecs.length];
          insertTt.run(cls.id, day, pIdx + 1, ts, rot[0], rot[1], rot[2]);
        });
      });
    }

    // 10. Remarks, Activities, and Cloud Notes across ALL 3,600 students
    const remarkedStudents = new Set((db.prepare('SELECT DISTINCT studentId FROM remarks').all() as Array<{ studentId: number }>).map((r) => r.studentId));
    const activityStudents = new Set((db.prepare('SELECT DISTINCT studentId FROM activities').all() as Array<{ studentId: number }>).map((r) => r.studentId));
    const cloudNoteStudents = new Set((db.prepare('SELECT DISTINCT studentId FROM cloud_notes').all() as Array<{ studentId: number }>).map((r) => r.studentId));

    const insertRemark = db.prepare(`
      INSERT INTO remarks (studentId, teacherId, teacherName, category, priority, note, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertActivity = db.prepare(`
      INSERT INTO activities (studentId, title, date, description, mediaUrl, mediaType, uploadedBy)
      VALUES (?, ?, ?, ?, ?, 'image', ?)
    `);
    const insertCloudNote = db.prepare(`
      INSERT INTO cloud_notes (studentId, category, content, createdAt)
      VALUES (?, ?, ?, ?)
    `);

    const noteSamples = [
      ['Study', 'Revise weekly Mathematics practice questions and organize Chronosphere lab checklist.'],
      ['Exam Prep', 'Review Science diagrams & definitions ahead of upcoming Term-2 unit evaluation.'],
      ['Project', 'Complete robotics/coding reflection notes and submit worksheet before Friday.'],
    ] as const;

    for (const st of students) {
      const cls = classById.get(st.classId);
      const tObj = (cls?.classTeacherId && teacherById.get(cls.classTeacherId)) || fallbackTeacher;
      if (!remarkedStudents.has(st.id)) {
        const tmpl = TEACHER_REMARK_TEMPLATES[st.id % TEACHER_REMARK_TEMPLATES.length];
        insertRemark.run(st.id, tObj.id, tObj.fullName, tmpl[0], tmpl[1], tmpl[2], nowIso);
      }
      if (!activityStudents.has(st.id)) {
        const act = ACTIVITY_TEMPLATES[(st.id + st.classId) % ACTIVITY_TEMPLATES.length];
        insertActivity.run(
          st.id,
          act[0],
          '2026-11-22',
          `${st.fullName} (${cls ? `${cls.name} - ${cls.section}` : 'MVA'}): ${act[2]}`,
          act[3],
          tObj.fullName
        );
      }
      if (!cloudNoteStudents.has(st.id)) {
        const cn = noteSamples[st.id % noteSamples.length];
        insertCloudNote.run(st.id, cn[0], cn[1], nowIso);
      }
    }

    // 11. Sample Student Class History (1 transfer/promotion entry per class)
    const histCount = (db.prepare('SELECT COUNT(*) as cnt FROM student_class_history').get() as { cnt: number }).cnt;
    if (histCount === 0) {
      const insertHist = db.prepare(`
        INSERT INTO student_class_history (
          studentId, fromClassId, fromClassName, fromRollNumber, toClassId, toClassName, toRollNumber,
          reason, notes, academicSession, prevAttendanceRate, prevAvgScore, shiftedByUsername, shiftedByRole, shiftedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-2027', ?, ?, 'Adminmva', 'ADMIN', ?)
      `);
      for (let idx = 0; idx < classes.length; idx++) {
        const curCls = classes[idx];
        const prevCls = classes[Math.max(0, idx - 1)];
        const st = roll1ByClass.get(curCls.id);
        if (!st) continue;
        insertHist.run(
          st.id,
          prevCls.id,
          `${prevCls.name} - ${prevCls.section}`,
          st.rollNumber,
          curCls.id,
          `${curCls.name} - ${curCls.section}`,
          st.rollNumber,
          'Annual Section Allocation 2026-27',
          `Confirmed ${curCls.wingName} section placement for session 2026–2027.`,
          94.2,
          87.5,
          nowIso
        );
      }
    }

    // 12. Extra Notices & Events across campus wings
    const noticeCnt = (db.prepare('SELECT COUNT(*) as cnt FROM notices').get() as { cnt: number }).cnt;
    if (noticeCnt < 6) {
      const insertNotice = db.prepare(`
        INSERT INTO notices (title, description, category, priority, audience, pinned, authorName, createdAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insertNotice.run(
        'Chronosphere Apple iMac & AI Lab Evaluations Open',
        'All Class Teachers (Classes 1–12) have published Term 1 Chronosphere Lab proficiency ratings and mentor feedback across Student & Teacher portals.',
        'Announcement', 'Important', 'All Users', 1, 'Ms. Sheetal Popli', nowIso
      );
      insertNotice.run(
        'MVA Transport & Hostel Winter Reporting Schedule',
        'Boarding students in Mantra, Petals, Paradise, Passion, Divine, Udaan, and Vista hostels are requested to verify winter gate pass logs via Enrollment Desk.',
        'Announcement', 'Normal', 'Parents', 0, 'Mr. Vikram Patidar', nowIso
      );
      insertNotice.run(
        'Term 2 Online UPI Fee Window & 0% Surcharge',
        'Parents can settle Term 2 Tuition & Lab invoices via PhonePe/GPay/BHIM UPI QR directly in the Student & Family Portal for instant receipt generation.',
        'Announcement', 'Important', 'Parents', 0, 'Mr. Ramesh Patidar', nowIso
      );
    }

    // 13. Seed Messages & Notifications across ALL portal roles (Admin, Wing Heads, Enrollment, Fee Staff, Teachers)
    const msgCount = (db.prepare('SELECT COUNT(*) as cnt FROM messages').get() as { cnt: number }).cnt;
    if (msgCount < 10) {
      const adminRow = db.prepare("SELECT id, fullName FROM users WHERE UPPER(username) = 'ADMINMVA' LIMIT 1").get() as
        | { id: number; fullName: string }
        | undefined;
      const adminId = adminRow?.id || 1;
      const adminName = adminRow?.fullName || 'Shri Anand Prakash Chouksey';

      const insertMsg = db.prepare(`
        INSERT INTO messages (senderId, recipientId, senderName, senderRole, subject, body, createdAt)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const insertNotif = db.prepare(`
        INSERT INTO notifications (userId, title, body, category, targetTab, isRead, createdAt)
        VALUES (?, ?, ?, ?, ?, 0, ?)
      `);

      // Wing Heads, Enrollment Staff, Fee Staff
      const staffAccounts = db
        .prepare("SELECT id, username, role, fullName FROM users WHERE role IN ('WING_HEAD', 'ENROLLMENT_STAFF', 'FEE_STAFF')")
        .all() as Array<{ id: number; username: string; role: string; fullName: string }>;

      for (const stf of staffAccounts) {
        if (stf.id !== adminId) {
          insertMsg.run(
            adminId,
            stf.id,
            adminName,
            'ADMIN',
            `2026-27 Campus Readiness · ${stf.username}`,
            `Dear ${stf.fullName}, all 60 homerooms, 3,600 student dossiers, attendance logs, and Chronosphere evaluations are live for your desk review.`,
            nowIso
          );
          insertNotif.run(
            stf.id,
            'Term 1 Campus Demo & Academic Sync Complete',
            'All 60 classes, staff registers, and wing rosters are active and ready for review.',
            'Campus',
            stf.role === 'WING_HEAD' ? 'classes' : stf.role === 'FEE_STAFF' ? 'fees' : 'students',
            nowIso
          );
        }
      }

      // Admin notifications & inbox
      insertNotif.run(
        adminId,
        'Campus-Wide 60-Class Dataset Synchronized',
        'Attendance registers, Chronosphere mentor evaluations, and Term 2 fee ledgers for 3,600 students are active.',
        'System',
        'overview',
        nowIso
      );

      // Teachers (TCH-01..TCH-60)
      for (const t of teacherRowsAll) {
        insertMsg.run(
          adminId,
          t.id,
          adminName,
          'ADMIN',
          'Homeroom Attendance & Chronosphere Cycle',
          `Dear ${t.fullName}, your homeroom roster (60 students), subject timetable, and Chronosphere lab evaluations are populated and active.`,
          nowIso
        );
        insertNotif.run(
          t.id,
          'Homeroom Register & Chronosphere Ready',
          '60 student profiles, attendance history, and Chronosphere mentor cards are loaded for your class.',
          'Academics',
          'attendance',
          nowIso
        );
      }
    }

    // 14. Additional Operational Audit Logs + V2 Marker
    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (actorUsername, actorRole, action, target, details, createdAt)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertAudit.run('WH-MANTRA', 'WING_HEAD', 'WING_ROSTER_VERIFIED', 'Mantra Wing (Classes 1–5)', 'Verified homeroom allocation across 25 Mantra sections (1,500 students).', nowIso);
    insertAudit.run('FEE-01', 'FEE_STAFF', 'FEE_LEDGER_GENERATED', '3,600 Student Ledgers', 'Synced Term 1 Paid receipts and Term 2 pending/UPI verification invoices across 60 classes.', nowIso);
    insertAudit.run('TCH-01', 'TEACHER', 'CHRONOSPHERE_PUBLISHED', 'Class 10 - A (60 Students)', 'Published Term 1 Chronosphere AI & Robotics ratings for all 60 students.', nowIso);
    insertAudit.run(
      'System',
      'ADMIN',
      'DEMO_ALL_SECTIONS_V2_SEEDED',
      'All Modules · 60 Classes · 3,600 Students · All Staff',
      `Seeded comprehensive demo records (Attendance, Marks, Chronosphere, Fees, Homework, Notes, Timetable, Remarks, Activities, Cloud Notes, Messages, Notifications) in ${Date.now() - startMs}ms.`,
      nowIso
    );

    db.exec('COMMIT');
    console.log(`[MVA DB] Comprehensive V2 demo data seeded across all sections in ${Date.now() - startMs}ms.`);
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('[MVA DB] Comprehensive V2 demo seeder error:', err);
    throw err;
  }
}
