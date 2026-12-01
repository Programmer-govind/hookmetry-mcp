# Hookmetry MCP

Diagnose webhook failures from your editor and turn a synthetic example into a regression test. The no-account demo covers Razorpay, n8n, and Stripe.

- [Setup and verification guide](https://hookmetry.com/docs/mcp)
- [Claude Desktop bundle](https://github.com/Programmer-govind/hookmetry-mcp/releases/download/v0.1.0/hookmetry.mcpb)

In Claude Desktop, open Settings, Extensions, Advanced settings, Install Extension, then select the bundle. Leave the endpoint credential empty for the demo. For live captures, use **MCP access** on a test endpoint in Hookmetry to issue a read-only, revocable credential.

This repository contains the public distribution metadata and release assets. The bundle vendors its runtime dependencies and contains only the MCP client code and synthetic examples.
