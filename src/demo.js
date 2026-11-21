const date = (day, h) => {
  const d = new Date();
  d.setDate(d.getDate() + day);
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};
export const sampleContext = {
  role: "teacher",
  school_name: "Fernwood School",
  school_id: "sample",
  display_name: "Alex Morgan",
  classes: [
    { id: "a", title: "Year 7 · Oak" },
    { id: "b", title: "Year 8 · Elm" },
  ],
  children: [],
};
export const sample = {
  homework: [
    {
      id: "h1",
      title: "The neighbourhood field journal",
      body: "Choose a familiar street. Map three plants and describe how they grow.",
      due_at: date(1, 15),
    },
    {
      id: "h2",
      title: "Patterns in everyday geometry",
      body: "Sketch three examples of symmetry from the school grounds.",
      due_at: date(2, 15),
    },
  ],
  worksheets: [],
  timetable: [
    ["Mathematics", "Year 7 · Oak", 9],
    ["Environmental science", "Year 8 · Elm", 11],
    ["Studio workshop", "Year 7 · Oak", 14],
  ].map(([title, description, h], i) => ({
    id: "t" + i,
    title,
    description,
    date: date(0, h),
  })),
  notices: [
    {
      id: "n1",
      title: "The school garden opens on Friday",
      body: "Classes are invited to visit the new planting beds during lunch.",
      published_at: date(-1, 10),
      important: false,
    },
    {
      id: "n2",
      title: "Family conference sign-ups",
      body: "Please speak with your class teacher to arrange a time.",
      published_at: date(-2, 10),
      important: true,
    },
  ],
  assessments: [
    {
      id: "a1",
      title: "Field notebook review",
      subject: "Science",
      exam_at: date(4, 10),
      max_score: 20,
    },
  ],
  grades: [],
  submissions: [],
  leaves: [],
  conversations: [],
  contacts: [],
  invoices: [],
};
