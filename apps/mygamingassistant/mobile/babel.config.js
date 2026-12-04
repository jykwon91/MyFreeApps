module.exports = (api) => {
  const isTest = api.env("test");
  return {
    presets: ["babel-preset-expo"],
    // Metro turns `import()` (how the shared WoW code loads its data files) into a lazy require itself.
    // Jest runs without Metro, and its runtime can't run `import()`.
    plugins: isTest ? ["@babel/plugin-transform-dynamic-import"] : [],
  };
};
