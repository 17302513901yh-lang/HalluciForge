# Research notes and design decisions

- Google Co-Scientist: https://deepmind.google/blog/co-scientist-a-multi-agent-ai-partner-to-accelerate-research/ — iterative hypothesis generation and tournament comparison inspire competing dossiers; no code copied and no parity claim.
- Microsoft Promptflow groundedness example: https://github.com/microsoft/promptflow/tree/main/examples/flows/evaluation/eval-groundedness — context-grounding motivates explicit provenance. Groundedness alone does not establish empirical truth.
- MCP legacy specification: https://modelcontextprotocol.io/specification/2025-11-25 — stdio tool discovery and invocation. Modern 2026 protocol and real client tests are follow-up work.
- Reverseport: https://github.com/laaielichter/Reverseport — evidence-led reconstruction is a potential optional integration. No runtime use or code reuse has been performed here.

Our original approach is a portable stateless dossier with explicit negative evidence and no automatic truth promotion. The first fixtures are synthetic and do not demonstrate real-world superiority.
