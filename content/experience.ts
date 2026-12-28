import type { Job } from "@/lib/types";

export const engineeringJobs: Job[] = [
  {
    company: "Changan Pakistan",
    logo: "changan.png",
    role: "Production Trainee Engineer",
    place: "Karachi",
    period: "Nov 2024 to Mar 2025",
    results: [
      { value: "22%", label: "fewer shower test failures" },
      { value: "15%", label: "faster part delivery" },
      { value: "12%", label: "fewer defects per unit" },
    ],
    points: [
      "Traced water leaks on the CS line to their root cause with a 5 Whys analysis.",
      "Designed a three-bed trolley in SOLIDWORKS to move parts between lines.",
      "Supervised 28 technicians during chassis installation.",
    ],
  },
  {
    company: "Atlas Honda",
    logo: "atlas-honda.png",
    role: "Engineering Intern",
    place: "Karachi",
    period: "Sept 2024 to Nov 2024",
    results: [
      { value: "25%", label: "higher technician productivity" },
      { value: "18%", label: "more efficient frame routing" },
    ],
    points: [
      "Designed four ergonomic jigs and fixtures that also lowered the risk of injury.",
      "Designed a motorcycle frame conveyor in SOLIDWORKS to replace manual transport.",
      "Worked with the assembly, welding, paint, maintenance and QA teams.",
    ],
  },
  {
    company: "Sui Southern Gas Company",
    logo: "ssgc.png",
    role: "Manufacturing Intern",
    place: "Karachi",
    period: "Jun 2023 to Sept 2023",
    points: [
      "Studied the G4 and G16 gas meter production lines and found two critical bottlenecks.",
      "Wrote a 12-page process improvement report that was put into use to cut production waste.",
      "Helped troubleshoot equipment to industrial safety and operating standards.",
    ],
  },
];

export const otherJobs: Job[] = [
  {
    company: "NYC Department of Education",
    logo: "nyc-doe.png",
    role: "Substitute Paraprofessional",
    period: "Sept 2025 to present",
    points: ["Support students in grades 3 to 5, one on one and in class, including students with special learning needs."],
  },
  {
    company: "JCPenney",
    logo: "jcpenney.png",
    role: "Floor Associate",
    period: "Aug 2025 to Jan 2026",
    points: ["Kept stockroom and floor inventory accurate, stocked and easy to find."],
  },
];
