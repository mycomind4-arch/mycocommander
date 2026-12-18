import { approveWriteRequest } from "../src/security/permission-store.js";
const id = process.argv[2];
if (!id) {
  console.error("Usage: npm run approve:write -- <request-id>");
  process.exit(1);
}
const request = await approveWriteRequest(id);
console.log(`Approved one write request for ${request.path}.`);
