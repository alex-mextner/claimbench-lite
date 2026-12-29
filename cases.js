const { fixtures, analyze } = require("./engine");
console.log(
  JSON.stringify(
    fixtures.map((x) => [x.name, x.text, x.label, analyze(x.text).output]),
  ),
);
