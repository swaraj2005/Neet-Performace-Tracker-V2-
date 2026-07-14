/* ============================================================
   syllabus.js
   NEET syllabus chapter lists (NCERT-based, class 11 & 12) and
   the syllabus-completion tracker.
   ============================================================ */

const Syllabus = (() => {

  const DATA = {
    physics: {
      '11th': [
        'Physical World and Measurement', 'Kinematics', 'Laws of Motion',
        'Work, Energy and Power', 'Motion of System of Particles and Rigid Body',
        'Gravitation', 'Properties of Bulk Matter', 'Thermodynamics',
        'Behaviour of Perfect Gas and Kinetic Theory', 'Oscillations and Waves'
      ],
      '12th': [
        'Electrostatics', 'Current Electricity', 'Magnetic Effects of Current and Magnetism',
        'Electromagnetic Induction and Alternating Currents', 'Electromagnetic Waves',
        'Optics', 'Dual Nature of Matter and Radiation', 'Atoms and Nuclei',
        'Electronic Devices'
      ]
    },
    chemistry: {
      '11th': [
        'Some Basic Concepts of Chemistry', 'Structure of Atom',
        'Classification of Elements and Periodicity in Properties',
        'Chemical Bonding and Molecular Structure', 'States of Matter',
        'Thermodynamics', 'Equilibrium', 'Redox Reactions', 'Hydrogen',
        's-Block Elements', 'p-Block Elements (Group 13 & 14)',
        'Organic Chemistry: Basic Principles and Techniques', 'Hydrocarbons',
        'Environmental Chemistry'
      ],
      '12th': [
        'Solid State', 'Solutions', 'Electrochemistry', 'Chemical Kinetics',
        'Surface Chemistry', 'General Principles of Isolation of Elements',
        'p-Block Elements (Group 15-18)', 'd and f Block Elements',
        'Coordination Compounds', 'Haloalkanes and Haloarenes',
        'Alcohols, Phenols and Ethers', 'Aldehydes, Ketones and Carboxylic Acids',
        'Organic Compounds Containing Nitrogen', 'Biomolecules', 'Polymers',
        'Chemistry in Everyday Life'
      ]
    },
    biology: {
      '11th': [
        'The Living World', 'Biological Classification', 'Plant Kingdom',
        'Animal Kingdom', 'Morphology of Flowering Plants',
        'Anatomy of Flowering Plants', 'Structural Organisation in Animals',
        'Cell: The Unit of Life', 'Biomolecules', 'Cell Cycle and Cell Division',
        'Photosynthesis in Higher Plants', 'Respiration in Plants',
        'Plant Growth and Development', 'Digestion and Absorption',
        'Breathing and Exchange of Gases', 'Body Fluids and Circulation',
        'Excretory Products and their Elimination', 'Locomotion and Movement',
        'Neural Control and Coordination', 'Chemical Coordination and Integration'
      ],
      '12th': [
        'Sexual Reproduction in Flowering Plants', 'Human Reproduction',
        'Reproductive Health', 'Principles of Inheritance and Variation',
        'Molecular Basis of Inheritance', 'Evolution',
        'Human Health and Disease', 'Microbes in Human Welfare',
        'Biotechnology: Principles and Processes',
        'Biotechnology and its Applications', 'Organisms and Populations',
        'Ecosystem', 'Biodiversity and Conservation', 'Environmental Issues'
      ]
    }
  };

  // Search synonyms so a filter like "genetics" surfaces the right chapters
  // even though NEET/NCERT chapter titles don't use that exact word.
  const SYNONYMS = {
    genetics: ['inheritance', 'variation', 'molecular basis'],
    ecology: ['ecosystem', 'organisms and populations', 'biodiversity', 'environmental'],
    'human physiology': [
      'digestion', 'breathing', 'body fluids', 'excretory', 'locomotion',
      'neural control', 'chemical coordination'
    ]
  };

  function subjects() {
    return Object.keys(DATA); // physics, chemistry, biology
  }

  function chaptersFor(subject, cls) {
    if (cls === 'Both' || !cls) {
      return [...(DATA[subject]?.['11th'] || []), ...(DATA[subject]?.['12th'] || [])];
    }
    return DATA[subject]?.[cls] || [];
  }

  function allChapters(subject) {
    return chaptersFor(subject, 'Both');
  }

  /* Flat list of {subject, cls, chapter} used for the tracker grid */
  function flatList() {
    const out = [];
    subjects().forEach(subject => {
      ['11th', '12th'].forEach(cls => {
        (DATA[subject][cls] || []).forEach(chapter => {
          out.push({ subject, cls, chapter, key: `${subject}::${chapter}` });
        });
      });
    });
    return out;
  }

  function matchesQuery(chapterName, query) {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    if (chapterName.toLowerCase().includes(q)) return true;
    const synonymTerms = SYNONYMS[q] || [];
    return synonymTerms.some(term => chapterName.toLowerCase().includes(term));
  }

  /* ---- completion tracking (stored via Storage.getSyllabusProgress) ---- */

  function isComplete(progress, subject, chapter) {
    return !!progress[`${subject}::${chapter}`];
  }

  function toggleComplete(progress, subject, chapter) {
    const key = `${subject}::${chapter}`;
    const next = { ...progress };
    if (next[key]) delete next[key];
    else next[key] = true;
    return next;
  }

  function completionStats(progress) {
    const all = flatList();
    const total = all.length;
    const done = all.filter(c => progress[`${c.subject}::${c.chapter}`]).length;
    const bySubject = {};
    subjects().forEach(subject => {
      const chaps = flatList().filter(c => c.subject === subject);
      const doneCount = chaps.filter(c => progress[`${c.subject}::${c.chapter}`]).length;
      bySubject[subject] = { done: doneCount, total: chaps.length };
    });
    return { total, done, percent: total ? Math.round((done / total) * 100) : 0, bySubject };
  }

  return {
    DATA, subjects, chaptersFor, allChapters, flatList, matchesQuery,
    isComplete, toggleComplete, completionStats
  };

})();
