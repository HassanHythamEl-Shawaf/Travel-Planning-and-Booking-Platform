// Starts a throwaway single-node MongoDB replica set (transactions need one)
// for CI and writes its URI to the file given as the first argument.
// It never touches the shared Atlas database.
const { writeFileSync } = require("node:fs");
const { MongoMemoryReplSet } = require("../../backend/node_modules/mongodb-memory-server");

MongoMemoryReplSet.create({ replSet: { count: 1 } }).then((replSet) => {
  writeFileSync(process.argv[2], replSet.getUri("ci"));
  setInterval(() => {}, 1 << 30); // keep running until the job ends
});
