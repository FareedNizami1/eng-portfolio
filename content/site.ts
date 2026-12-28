export const site = {
  name: "Syed Fareed Nizami Alam",
  /** The name in the header. The words with `big` stand out. */
  nameParts: [{ text: "Syed", big: true }, { text: "Fareed" }, { text: "Nizami" }, { text: "Alam", big: true }] as { text: string; big?: boolean }[],
  title: "Syed Fareed Nizami Alam, mechatronics engineer",
  description:
    "Mechatronics engineer in New York, studying for a master's in mechanical engineering at Stevens Institute of Technology. Robotics, CAD and production engineering projects.",
  headline: ["I'm Fareed.", "I design machines, build them and make them move."],
  intro:
    "Mechatronics engineer in New York, studying for a master's in mechanical engineering at Stevens Institute of Technology.",
  email: "fareedalam64@gmail.com",
  linkedin: "https://www.linkedin.com/in/syed-fareed-alam-nizami/",
  github: "https://github.com/FareedNizami1",
  resume: "/resume.pdf",
  workStatus: "U.S. permanent resident. No visa sponsorship needed.",
};

export const about = {
  paragraphs: [
    "I grew up in Karachi, where you learn early to solve problems without waiting for perfect conditions. That is a big part of why I chose mechatronics: it sits where mechanical systems, electronics and software meet.",
    "In 2025 my family and I moved to the United States. What I enjoy most is the full process: a rough concept, then CAD, a prototype, a test, finding what doesn't work, and trying again. If something is wrong, the machine tells you immediately.",
  ],
  skills: [
    { group: "CAD", items: "SOLIDWORKS, Creo, Autodesk Inventor" },
    { group: "Control and simulation", items: "Arduino, MATLAB, Simulink, Simscape" },
    { group: "Programming", items: "C++, Python, JavaScript" },
    { group: "Production", items: "Root cause analysis, jigs and fixtures, DPU tracking" },
  ],
};
