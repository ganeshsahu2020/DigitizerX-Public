import React from"react";

export const lazyPage=(factory)=>React.lazy(factory);

// Auth + Shell
export const Login=lazyPage(()=>import("../components/Login.jsx"));
export const LandingPage=lazyPage(()=>import("../components/LandingPage.jsx"));

// If you truly have this file, keep it; otherwise REMOVE this export entirely.
// export const DashboardLayout=lazyPage(()=>import("../components/layout/DashboardLayout.jsx"));

// Heavy modules (split these!)
export const VendorManagement=lazyPage(()=>import("../components/submodules/Procurement/VendorManagement.jsx"));
export const AssetManagement=lazyPage(()=>import("../components/submodules/Engineering/AssetManagement.jsx"));