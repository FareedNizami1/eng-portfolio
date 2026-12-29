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
    "I grew up in Karachi and studied mechatronics there, because it brings mechanical systems, electronics and software together. As a student I built a cocktail machine, a robot that shoots table tennis balls and a robotic arm that sorts parts with a camera. After graduating I worked at Atlas Honda and Changan Pakistan, where I designed equipment for their production lines.",
    "My family and I moved to the United States in 2025. I'm now doing my master's at Stevens, and robotics and control is my main focus. One of my projects there gets a seven-joint robot arm to its target without hitting anything on the way. What I enjoy most is building a machine, finding out what doesn't work, and fixing it until it does.",
  ],
  skills: [
    { group: "CAD", items: "SOLIDWORKS, Creo, Autodesk Inventor" },
    { group: "Control and simulation", items: "Arduino, MATLAB, Simulink, Simscape" },
    { group: "Programming", items: "C++, Python, JavaScript" },
    { group: "Production", items: "Root cause analysis, jigs and fixtures, DPU tracking" },
  ],
};
