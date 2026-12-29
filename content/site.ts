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
  workStatus: "I'm a U.S. permanent resident, so I don't need visa sponsorship.",
};

export const about = {
  paragraphs: [
    "I grew up in Karachi, where you learn early to solve problems without waiting for perfect conditions. That's a big part of why I became an engineer. I like the moment when an idea stops being an idea and turns into something real.",
    "In 2025 my family and I moved to the United States to start again. It wasn't easy, but it made me more patient, and it taught me to figure things out one step at a time. I like engineering for a similar reason: it's honest. If something doesn't work, it tells you right away, and you get to try again. I'm happiest working with curious people who like getting into the details.",
  ],
  skills: [
    { group: "CAD", items: "SOLIDWORKS, Creo, Autodesk Inventor" },
    { group: "Control and simulation", items: "Arduino, MATLAB, Simulink, Simscape" },
    { group: "Programming", items: "C++, Python, JavaScript" },
    { group: "Production", items: "Root cause analysis, jigs and fixtures, DPU tracking" },
  ],
};
