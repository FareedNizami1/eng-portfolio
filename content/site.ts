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
    "I grew up in Karachi, Pakistan, and moved to New York in 2025. Starting over in a new country taught me to be patient and not to be afraid of starting from scratch. That's also what draws me to engineering.",
    "I've always been fascinated that something in a person's imagination can become a real, physical thing. When a machine finally moves, I know every movement began with a thought, a calculation, and probably a few failed attempts.",
    "I ask a lot of questions, occasionally overthink the simplest things, and genuinely enjoy figuring out how things work. Away from engineering, you'll probably find me playing soccer or cricket, going for a long drive, or taking a supposedly friendly video game a little too seriously.",
    "One day I'd like to build something that makes someone's life a little easier, even if they never know my name.",
  ],
  skills: [
    { group: "CAD", items: "SOLIDWORKS, Creo, Autodesk Inventor" },
    { group: "Control and simulation", items: "Arduino, MATLAB, Simulink, Simscape" },
    { group: "Programming", items: "C++, Python, JavaScript" },
    { group: "Production", items: "Root cause analysis, jigs and fixtures, DPU tracking" },
  ],
};
