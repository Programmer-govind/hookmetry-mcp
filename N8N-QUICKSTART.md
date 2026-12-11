# Diagnose an n8n workflow failure in VS Code

[Read this walkthrough on Hookmetry.com](https://hookmetry.com/docs/n8n-debugging).

Follow the original webhook through its HTTP response, reported execution, and destination check. [n8n webhook case study](./N8N-CASE-STUDY.md)

## Try the n8n demo without an account

[Install Hookmetry in VS Code](https://hookmetry.com/docs/mcp), keep `--demo` enabled, and paste this into Copilot Chat in Agent mode.

> Use Hookmetry's `diagnose_failure` tool with ID `demo-n8n`. Explain why this report has no execution ID and include the Hookmetry source link.

The synthetic report shows what a trigger-level failure can look like before n8n has a saved execution ID.

## Download and import the sandbox workflows

- [Error reporter](./examples/n8n/error-reporter.json)
- [Order webhook](./examples/n8n/order-webhook.json)

Save each JSON file and use **Import from File** in n8n. In the error reporter’s **Report failure** node, replace the loopback URL with your persistent Hookmetry test endpoint. Select the imported error reporter in the order workflow’s settings, then publish both workflows. The order webhook responds immediately and then stops at **Stop And Error**.

## Create the sandbox failure manually

Use a sandbox n8n instance and a persistent Hookmetry test endpoint. You will need a Hookmetry account to read recorded failures. Keep the capture URL and read-only MCP credential in your own setup.

1. In n8n, create an error workflow with an **Error Trigger** and an **HTTP Request** node. Set the request to POST to your persistent Hookmetry capture URL. Add the header `X-Hookmetry-Source: n8n`. Enable **Send Body**, select **JSON**, and enter the body below as an expression. Save and publish the error workflow before running the main workflow.
2. In a second workflow, connect a **Webhook** trigger to a **Stop And Error** node named **Stop And Error**. Configure the webhook to accept **POST** and respond **Immediately**. Set the error message in **Stop And Error** to `Hookmetry sandbox failure`. In workflow settings, select your error workflow and enable saving failed production executions.
3. Publish the webhook workflow and call its **Production URL** with a test POST. The error workflow runs when the live trigger fails. Open **Executions** in n8n and note the workflow ID, failed execution ID, and final node.

```javascript
{{ ({
  type: 'n8n.execution.failed',
  workflow: { id: $json.workflow.id },
  execution: {
    id: $json.execution?.id,
    lastNodeExecuted: $json.execution?.lastNodeExecuted
  },
  error: {
    name: $json.execution?.error?.name ?? $json.trigger?.error?.name,
    message: $json.execution?.error?.message ?? 'Workflow failed'
  }
}) }}
```

The sandbox sends the actual error message to Hookmetry. When adapting this example to a real workflow, use a fixed label or redact the message if it can contain credentials or customer data.

### Send the test POST

Replace the example URL with the main workflow's **Production URL**. Use Bash or Zsh on macOS and Linux.

```bash
curl -X POST 'https://YOUR_N8N_HOST/webhook/YOUR_PATH' \
  -H 'Content-Type: application/json' \
  -d '{"orderId":101}'
```

In PowerShell

```powershell
Invoke-RestMethod -Method Post -Uri 'https://YOUR_N8N_HOST/webhook/YOUR_PATH' `
  -ContentType 'application/json' -Body '{"orderId":101}'
```

## Inspect and save the capture

1. Open your test endpoint in Hookmetry. Confirm the failure appears and open **MCP access** to issue a read-only credential. Set `HOOKMETRY_MCP_TOKEN` in your editor's user configuration, remove `--demo`, and restart the server.
2. In Agent chat, ask **Use Hookmetry to list the latest failure, diagnose it, and cite the recorded n8n workflow ID, execution ID, and last node.** Expand the tool call and compare its values with n8n. If an ID is missing, check that failed executions are saved. Trigger-level failures can arrive without an execution ID.
3. Open the capture link from the diagnosis. Look for `Hookmetry sandbox failure` under **n8n execution**. Choose **Save as test**, review the JSON fixture, set the expected status for your local error-report receiver, and download `webhook-regression.test.cjs`.
4. Run the test against a local receiver for the error report. The test exercises the receiver's response to the report fixture. Use the live n8n sandbox to reproduce the upstream workflow execution.

```powershell
$env:HOOKMETRY_TEST_URL = 'http://127.0.0.1:3000/n8n-reports'
node --test .\webhook-regression.test.cjs
```

In Bash or Zsh

```bash
HOOKMETRY_TEST_URL='http://127.0.0.1:3000/n8n-reports' node --test ./webhook-regression.test.cjs
```

[Hookmetry editor setup](https://hookmetry.com/docs/mcp) · [n8n error workflows](https://docs.n8n.io/flow-logic/error-handling/)
