---
tags: [penpot-atomic-design]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill]
---

We imported our old Figma library into Penpot. Components are named like `Button / Primary / Hover`, `Button / Primary / Default`, colours exist only as library colours with hex values, and everything sits on a single page called Components. Screens in two other files use these components. Give me an audit and a step-by-step migration plan.
