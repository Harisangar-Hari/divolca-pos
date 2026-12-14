import { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";

import Login from "./pages/Login";
import POSPage from "./pages/pos/POSPage";
import ReturnPOSPage from "./pages/pos/ReturnPOSPage";
import ProtectedRoute from "./components/ProtectedRoute";
import Toast from "./components/ui/toast";
import { logoutApi } from "./api/authApi";

function Shell() {
  const [page, setPage] = useState<"pos" | "return">("pos");
  const navigate = useNavigate();

  const user = JSON.parse(localStorage.getItem("user") || "null");

  const handleLogout = async () => {
    await logoutApi();
    localStorage.removeItem("token");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("user");
    navigate("/login", { replace: true });
  };

  return (
    <>
      <Toast />

      <div className="flex items-center gap-1 p-2 bg-gradient-to-r from-[#2F5BE8] via-[#3A63F5] to-[#5B7CFF] sticky top-0 z-30 shadow-lg shadow-[#2F5BE8]/25">
        <button
          onClick={() => setPage("pos")}
          className={`px-4 py-2 rounded-xl text-[14px] font-medium transition ${page === "pos"
            ? "bg-white text-[#2447C7] shadow-md"
            : "text-white/75 hover:text-white hover:bg-white/15"
            }`}
        >
          POS
        </button>

        <button
          onClick={() => setPage("return")}
          className={`px-4 py-2 rounded-xl text-[14px] font-medium transition ${page === "return"
            ? "bg-white text-[#2447C7] shadow-md"
            : "text-white/75 hover:text-white hover:bg-white/15"
            }`}
        >
          Returns
        </button>

        {/* SPACER */}
        <div className="flex-1" />

        {/* USER + LOGOUT */}
        {user && (
          <div className="flex items-center gap-3 pr-2">
            <div className="text-right leading-tight">
              <p className="text-[12px] font-medium text-white/95">
                {user.fullName || user.username}
              </p>
              <p className="text-[10px] font-mono text-white/70 uppercase">
                {user.role}
              </p>
            </div>

            <button
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg text-[12px] font-medium bg-white/15 text-white hover:bg-white/25 transition"
            >
              Logout
            </button>
          </div>
        )}
      </div>

      {page === "pos" && <POSPage />}
      {page === "return" && <ReturnPOSPage />}
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Shell />
            </ProtectedRoute>
          }
        />

        {/* Any unknown path → home (which will redirect to /login if not authed) */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}