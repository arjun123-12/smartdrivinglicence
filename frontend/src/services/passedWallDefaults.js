const allLearners = [
  {
    id: 1,
    name: 'Jackson',
    suburb: 'Warradale Park',
    image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80',
    feedback: 'Passed first attempt with examiner Satish! Clear guidance and calm test prep.',
  },
  {
    id: 2,
    name: 'Jatin',
    suburb: 'Wynn Vale',
    image: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=600&q=80',
    feedback: 'Warmup lesson in Modbury test centre gave me total confidence on the 3-point turn.',
  },
  {
    id: 3,
    name: 'Jayden',
    suburb: 'Elizabeth',
    image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80',
    feedback: 'Dual-control automatic car was immaculate. Got my P-plates on Saturday morning!',
  },
  {
    id: 4,
    name: 'Jonathan',
    suburb: 'Adelaide CBD',
    image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80',
    feedback: 'Overseas licence converted smoothly in Thebarton hub. 10/10 recommend A1 Smart Driving.',
  },
  {
    id: 5,
    name: 'Alvin',
    suburb: 'Campbelltown',
    image: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=600&q=80',
    feedback: 'Instructors are so patient and experienced. Passed with 98% score.',
  },
  {
    id: 6,
    name: 'Tong',
    suburb: 'Norwood',
    image: 'https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?auto=format&fit=crop&w=600&q=80',
    feedback: 'Booked online in 2 minutes. Transparent pricing with zero hidden fees.',
  },
];
export default {
  enabled: true,
  eyebrow: 'South Australian Milestones',
  title: 'Passed with A1 Smart Driving.',
  highlightWord: 'A1 Smart Driving.',
  subtitle: "Over 1,200 Adelaide drivers have achieved their provisional licence through our accredited network. Join South Australia's highest-rated driving school.",
  learners: allLearners.map((learner) => ({
    ...learner,
    id: String(learner.id),
    badge: 'FIRST-TIME PASS',
    active: true,
  })),
};