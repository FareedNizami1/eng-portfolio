import type { Certificate, Course, School } from "@/lib/types";

export const schools: School[] = [
  {
    name: "Stevens Institute of Technology",
    logo: "stevens.png",
    degree: "Master of Engineering, Mechanical Engineering",
    period: "Expected July 2027",
    details: ["Robotics and control concentration", "GPA 4.0"],
  },
  {
    name: "SZABIST",
    logo: "szabist.png",
    degree: "Bachelor of Engineering, Mechatronics",
    period: "2020 to 2024",
    details: ["Chancellor Honor Roll", "Merit scholarship", "GPA 3.51"],
  },
  {
    name: "Alpha College",
    logo: "alpha.png",
    degree: "Pre-Engineering",
    period: "2017 to 2019",
    details: ["Mathematics, physics and chemistry", "STEM Society"],
  },
];

// Add a course and the section appears on the live site. While the list is empty it stays hidden there.
// Courses are grouped by school and then by term, in the order they appear here.
// Example: { name: "Design for Manufacturability", provider: "Stevens Institute of Technology", date: "Fall 2026" },
export const courses: Course[] = [
  { name: "Robot Manipulators", provider: "Stevens Institute of Technology", date: "Fall 2026" },
  { name: "Introduction to Robotics", provider: "Stevens Institute of Technology", date: "Fall 2026" },
  { name: "Advanced Product Development", provider: "Stevens Institute of Technology", date: "Fall 2026" },
  { name: "Modeling and Simulation", provider: "Stevens Institute of Technology", date: "Spring 2026" },
  { name: "Optimization Principles in Mechanical Engineering", provider: "Stevens Institute of Technology", date: "Spring 2026" },
  { name: "Engineering Analysis I", provider: "Stevens Institute of Technology", date: "Spring 2026" },
  { name: "Artificial Intelligence and Computer Vision", provider: "SZABIST" },
  { name: "Digital Image Processing", provider: "SZABIST" },
  { name: "Industrial Automation", provider: "SZABIST" },
  { name: "Microcontrollers", provider: "SZABIST" },
  { name: "Electric Circuit Design", provider: "SZABIST" },
  { name: "Object-Oriented Programming and Algorithms", provider: "SZABIST" },
];

export const certificates: Certificate[] = [
  { name: "Supervised Machine Learning" },
  { name: "Advanced Learning Algorithms" },
];
