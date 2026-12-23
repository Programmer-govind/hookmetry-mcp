# Hookmetry MCP

Capture a test webhook without an account. Diagnose n8n workflow failures and try a synthetic Standard Webhooks v1 signing failure from your editor.

**n8n quickstart** — Try the no-account demo, diagnose a recorded workflow failure, and save it as a test. [GitHub quickstart](./N8N-QUICKSTART.md) · [Hookmetry walkthrough](https://hookmetry.com/docs/n8n-debugging)

See the sandbox results for execution starts and destination records. [n8n webhook case study](./N8N-CASE-STUDY.md)

## Install and verify

Use the [editor setup guide](https://hookmetry.com/docs/mcp) for VS Code, Cursor, and Claude. The stdio launcher requires Node.js 22.18 or newer.

```sh
npx --yes @hookmetry/mcp@0.1.6 --demo
```

Open GitHub Copilot Chat in Agent mode and ask **Use Hookmetry's diagnose_failure tool with ID demo-standard-webhooks. Which check failed? Include the source link.** Look for a Hookmetry tool call and a failed **Signature Comparison** check. This uses a labeled synthetic fixture. The marketplace launcher starts without a Hookmetry account or token. Try `demo-n8n` to inspect an example of a missing execution ID.

## Try your own test webhook

1. Ask your editor to use Hookmetry to create a temporary test endpoint. Keep the URL private.
2. Send a sandbox webhook to the URL.
3. Ask Hookmetry to list recent test requests. It reports receipt time, size, declared body type, and any recognized signature header families. The temporary capture does not validate signatures or report what happened in another application.

For recorded failures, open **MCP access** on a persistent Hookmetry endpoint and issue a credential. Store it as `HOOKMETRY_MCP_TOKEN` in your editor's user settings or secret store, and remove `--demo`. The credential is read-only, scoped to one endpoint, revocable, and expires in 24 hours.

## Tools and data access

| Tool | What it returns |
| --- | --- |
| `list_failures` | Recent recorded failure summaries, or synthetic examples in demo mode |
| `diagnose_failure` | Recorded evidence and a source link. For an n8n report this can include the workflow ID, execution ID, and last node reported by n8n |
| `export_regression_test` | A Node.js test using a synthetic fixture |
| `create_test_endpoint` | A private, temporary Hookmetry capture URL and its expiration |
| `list_recent_test_requests` | A metadata summary of requests received in the active temporary session |

The launcher runs on your machine over stdio. The synthetic demo runs locally after installation. Temporary capture and recorded diagnostics contact `https://api.hookmetry.com`. The temporary tester stores the test webhook until it expires. MCP returns summaries to the editor and omits raw payloads, header values, endpoint credentials, and n8n error stacks. Hookmetry counts temporary MCP sessions, sessions that receive a first request, and total received requests as aggregate usage. The launcher does not send an analytics event on startup or when running the synthetic demo.

## Verify the download

The [npm package](https://www.npmjs.com/package/@hookmetry/mcp/v/0.1.6) and [Claude Desktop extension](https://github.com/Programmer-govind/hookmetry-mcp/releases/download/v0.1.6/hookmetry.mcpb) use the same launcher. Review the [release source](https://github.com/Programmer-govind/hookmetry-mcp/tree/v0.1.6) and [download checksums](https://github.com/Programmer-govind/hookmetry-mcp/releases/tag/v0.1.6). The [official MCP Registry entry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.Programmer-govind%2Fhookmetry/versions/0.1.6) includes the desktop bundle's SHA-256 digest.

[Hookmetry support](https://hookmetry.com/docs/support) · [Report a launcher issue](https://github.com/Programmer-govind/hookmetry-mcp/issues)

## License

The MCP client is available under the [MIT License](./LICENSE).
