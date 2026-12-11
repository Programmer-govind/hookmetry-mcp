# What happened after n8n returned HTTP 200?

An n8n webhook can acknowledge a request before the workflow finishes. If an expected result is missing, the operator needs to know which execution handled that request and whether the record reached its destination.

We tested synthetic orders with two sandbox workflows using n8n 2.50.6 and Hookmetry CLI 1.2.0. The CLI forwarded each captured POST to n8n and recorded its HTTP response. The start report linked the capture to an n8n execution ID. For the destination check, the CLI confirmed that the execution succeeded and looked up the capture’s trace ID using a read-only connection.

## Sandbox results

| Scenario | Hookmetry capture | Independent check |
| --- | --- | --- |
| The start-reporting node is disconnected | n8n returned HTTP 200. Hookmetry showed **No execution start observed** after the wait window. | n8n’s execution history recorded a successful run. |
| The workflow skips the write for `{"orderId":102,"skipWrite":true}` | Hookmetry showed **Expected record not found** on the capture linked to the successful execution. | The destination had zero rows for the capture’s trace ID. |
| The workflow writes the order for `{"orderId":101}` | Hookmetry showed **Expected record found** on the capture linked to the successful execution. | The destination had a row for the capture’s trace ID. |

The destination lookup confirms that a row exists for the trace. Use a workflow test to assert individual field values. A connection or permission error produces **Could not verify the destination record**.

## Reproduce the checks

1. Create a dedicated Hookmetry test endpoint and install Hookmetry CLI 1.2.0. Point the listener at the published n8n workflow’s **Production URL** and send test requests to the Hookmetry capture URL. [Setup instructions and commands](https://hookmetry.com/docs/n8n-debugging#workflow-checks)
2. Import the start-check workflow and run it with **Report execution start** connected. Then disconnect that node, republish the workflow, and send a fresh request. [Download the execution start workflow](https://hookmetry.com/examples/n8n/start-check.json)
3. Import the destination-check workflow with a sandbox write credential. Give the CLI n8n execution read access and a read-only connection to your sandbox destination. Send the normal request first, then send the request with `skipWrite` enabled. [Download the destination-check workflow](https://hookmetry.com/examples/n8n/postgres-destination-check.json)
4. Open each original capture and inspect the **n8n execution start check** panel. Use the reported execution ID and the capture’s trace ID to compare what n8n and the destination recorded.
