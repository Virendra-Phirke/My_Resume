/**
 * Starter resume templates for creating new role-focused profiles.
 */

export const ROLE_PRESETS = Object.freeze([
  {
    id: "fullstack",
    label: "Full Stack Software Engineer",
    description: "React, TypeScript, Node.js, PostgreSQL & cloud architecture.",
    data: {
      name: "ALEX MORGAN",
      subtitle: "Full Stack Software Engineer",
      contact: {
        location: "San Francisco, CA",
        email: "alex.morgan@example.com",
        phone: "+1 555 234 5678",
        github: "github.com/alexmorgan",
        githubUrl: "https://github.com/alexmorgan",
        linkedin: "linkedin.com/in/alexmorgan",
        linkedinUrl: "https://linkedin.com/in/alexmorgan"
      },
      summary:
        "Full Stack Engineer with 4+ years building low-latency web applications using TypeScript, React, Node.js, and PostgreSQL. Proven track record shipping scalable APIs and improving core web vitals.",
      skills: [
        { label: "Languages", value: "TypeScript, JavaScript, Python, SQL" },
        { label: "Frontend", value: "React.js, Next.js, Tailwind CSS, Vite" },
        { label: "Backend & Data", value: "Node.js, Express, PostgreSQL, Redis, GraphQL" },
        { label: "Cloud & DevOps", value: "AWS, Docker, GitHub Actions, Terraform" }
      ],
      experience: [
        {
          role: "Senior Software Engineer",
          company: "Northstar Cloud",
          location: "Remote",
          dates: "Mar 2023 – Present",
          bullets: [
            "Architected an event-driven billing pipeline processing 2M+ monthly transactions with 99.98% uptime.",
            "Reduced dashboard p95 page load from 2.4s to 680ms by introducing query caching and code-splitting."
          ]
        }
      ],
      projects: [
        {
          title: "FlowTrace — Distributed Request Profiler",
          link: "github.com/alexmorgan/flowtrace",
          url: "https://github.com/alexmorgan/flowtrace",
          tech: "TypeScript · Node.js · PostgreSQL · React",
          bullets: [
            "Built a lightweight OpenTelemetry trace visualizer handling 50k+ spans/min in the browser."
          ]
        }
      ],
      education: [
        {
          degree: "B.S. in Computer Science",
          year: "2021",
          institution: "State University",
          gradeLabel: "GPA:",
          grade: "3.8 / 4.0"
        }
      ],
      languages: [{ name: "English", level: "Native" }]
    }
  },
  {
    id: "analyst",
    label: "Data & Business Analyst",
    description: "SQL, Python, BI dashboards, forecasting & stakeholder reporting.",
    data: {
      name: "PRIYA SHARMA",
      subtitle: "Data Analyst | SQL · Python · Power BI",
      contact: {
        location: "Bengaluru, India",
        email: "priya.sharma@example.com",
        phone: "+91 98765 43210",
        linkedin: "linkedin.com/in/priyasharma",
        linkedinUrl: "https://linkedin.com/in/priyasharma",
        github: "github.com/priyasharma",
        githubUrl: "https://github.com/priyasharma"
      },
      summary:
        "Analytical Data Analyst skilled in SQL, Python, and Power BI. Experienced transforming raw product and revenue datasets into executive dashboards and automated KPI pipelines.",
      skills: [
        { label: "Query & Programming", value: "SQL (PostgreSQL, BigQuery), Python (Pandas, NumPy)" },
        { label: "BI & Visualization", value: "Power BI, Tableau, Looker Studio, Excel" },
        { label: "Analytics", value: "A/B Testing, Cohort Retention, Funnel Analysis, Forecasting" }
      ],
      experience: [
        {
          role: "Data Analyst",
          company: "FinMetric Insights",
          location: "Bengaluru, India",
          dates: "Jul 2023 – Present",
          bullets: [
            "Automated weekly revenue cohort reports in SQL and Python, saving 10+ analyst hours per week.",
            "Identified checkout drop-off drivers via funnel analysis, lifting conversion rate by 8.5%."
          ]
        }
      ],
      projects: [
        {
          title: "Retail Demand Forecasting Dashboard",
          tech: "Python · Scikit-learn · BigQuery · Power BI",
          bullets: [
            "Built time-series demand models across 120 SKUs reducing stockout incidents by 19%."
          ]
        }
      ],
      education: [
        {
          degree: "B.Tech in Information Technology",
          year: "2023",
          institution: "National Institute of Technology",
          gradeLabel: "CGPA:",
          grade: "8.6"
        }
      ],
      certifications: ["Google Data Analytics Professional Certificate"],
      languages: [
        { name: "English", level: "Fluent" },
        { name: "Hindi", level: "Native" }
      ]
    }
  },
  {
    id: "minimal",
    label: "Minimal Blank Starter",
    description: "Clean barebones structure ready to fill from scratch.",
    data: {
      name: "YOUR FULL NAME",
      subtitle: "Target Job Title",
      contact: {
        location: "City, Country",
        email: "you@example.com",
        phone: "+1 000 000 0000",
        linkedin: "linkedin.com/in/yourhandle",
        linkedinUrl: "https://linkedin.com/in/yourhandle"
      },
      summary: "2–3 sentence overview of your background, core strengths, and target role.",
      skills: [
        { label: "Core Skills", value: "Skill 1, Skill 2, Skill 3" }
      ],
      experience: [
        {
          role: "Job Title",
          company: "Company Name",
          location: "City",
          dates: "Month YYYY – Present",
          bullets: ["Quantified achievement or impact statement."]
        }
      ],
      education: [
        {
          degree: "Degree Name",
          year: "YYYY",
          institution: "Institution Name"
        }
      ]
    }
  }
]);
