const build = require("../catalog"),
  evidence = require("../cases");
const { fixtures } = require("../engine");
console.log(JSON.stringify(build(fixtures).map(evidence)));
