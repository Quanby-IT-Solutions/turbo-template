# Backend brief

For high-risk work, before code. One line each; "doesn't apply, because" is a valid answer. Put it in the conversation or the pull request, not in a new file.

| Question | Answer |
| --- | --- |
| Goal | What can someone do afterwards that they can't now? |
| Callers | Web, mobile, a job, another service. Which versions are already out? |
| Contract | New, additive or breaking? Which fields, errors and statuses change? |
| Data | Which tables? What must always be true, and which constraint enforces it? |
| Access | Who may do what to which rows? What do they get for someone else's row? |
| Twice | What happens when the same request arrives again? |
| At once | Which two requests could collide, and what stops them? |
| Halfway | If the process dies after each step, what is left behind, and who repairs it? |
| Dependencies | What does it wait on, for how long, and what then? |
| Volume | Rows now and in a year. Requests per second. Say when it is a guess |
| Rollout | Migration order, old code with new schema, and how to go back |
| Watch | The log line, metric or trace that shows it is failing |
| Evidence | The tests and measurements that would convince a skeptic |
