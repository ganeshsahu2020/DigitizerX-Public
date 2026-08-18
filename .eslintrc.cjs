/* eslint config for JS + React (no TypeScript) */
module.exports={
  root:true,
  env:{browser:true,es2023:true,node:true},
  extends:[
    "eslint:recommended",
    "plugin:react/recommended",
    "plugin:react-hooks/recommended",
    "plugin:import/recommended",
    "prettier",
  ],
  settings:{
    react:{version:"detect"},
    "import/resolver":{
      alias:{map:[["@","./src"]],extensions:[".js",".jsx"]},
      node:{extensions:[".js",".jsx"]},
    },
  },
  parserOptions:{
    ecmaVersion:"latest",
    sourceType:"module",
    ecmaFeatures:{jsx:true},
  },
  rules:{
    // React 17+ / Vite: no need to import React in scope
    "react/react-in-jsx-scope":"off",
    "react/prop-types":"off",

    // ✅ Biggest pain points: turn into warnings or disable
    "no-unused-vars":["warn",{
      argsIgnorePattern:"^_",
      varsIgnorePattern:"^_",
      ignoreRestSiblings:true,
    }],
    "react/no-unescaped-entities":"off",
    "react/display-name":"off",
    "no-useless-escape":"warn",

    // Hooks rule is useful, but too noisy in complex screens
    "react-hooks/exhaustive-deps":"warn",

    // Import plugin “noise” rules (safe to relax)
    "import/no-named-as-default":"off",
    "import/no-named-as-default-member":"off",

    // keep stylistic noise low
    "import/order":["warn",{"newlines-between":"always"}],
    "no-console":["warn",{allow:["warn","error"]}],

    // allow empty *catch* only (your current behavior)
    "no-empty":["error",{allowEmptyCatch:true}],
  },

  // don’t lint build output, binaries, or config files
  ignorePatterns:[
    "dist/",
    "node_modules/",
    "knowledge/",
    "public/*.glb",
    "vite.config.*",
    "tailwind.config.*",
    "postcss.config.*",
    "*.config.*",
  ],
};