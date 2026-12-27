---
tags: [penpot-atomic-design]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill]
---

I have an HTML prototype of a new four-step welcome flow, in dark mode, for phone and tablet. The tablet version is the phone layout with the hero block scaled by 1.35 in CSS. It uses a 14 px gap in a few places and a headline at 43 px on the tablet; our Penpot library has spacing tokens at 12 and 16 and a type scale that ends at 32. The library already has buttons, a progress indicator and icons. Build the flow in Penpot through the MCP server. Tell me what you do first and how you make sure I do not have to audit and repair it afterwards.
