import { createServer } from "node:http";
import { once } from "node:events";
import next from "next";

// Keep the test server in the runner so Windows can release the port on teardown.
export default async function setup() {
  const hostname = "127.0.0.1";
  const port = 3179;
  const app = next({ dev: false, hostname, port });
  await app.prepare();
  const server = createServer(app.getRequestHandler());
  server.listen(port, hostname);
  await once(server, "listening");
  return async () => {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
    await app.close();
  };
}
