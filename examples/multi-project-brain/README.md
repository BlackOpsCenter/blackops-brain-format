# Work brain (example)

An example brain with projects: one folder holding two projects, Project Alpha (active) and Project Beta (archived), plus the people and reference notes they share. Everything in it is made up.

It shows the layout from [SPEC.md](../../SPEC.md#projects):

- `brain.json` lists the projects, each one a section, and who the owner is.
- `sections/project-alpha/` holds that project's notes, with subfolders for meetings, transcripts and decisions.
- `sections/people/` and `sections/reference/` are shared by every project.
- `TASKS.md` has a heading for General and one per project.
- `outputs/project-alpha/` holds deliverables, which aren't notes.

Copy it and open it in your agent the same way as the [starter brain](../../starter-brain/README.md). The repo's tests run against it too.
