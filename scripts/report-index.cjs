module.exports = class ReportIndex {
  onExit() {
    require("./artifacts.cjs").updateIndex();
  }
};
