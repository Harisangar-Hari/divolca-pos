import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { loginApi } from "../api/authApi";
import logo from "../assets/logo.jpeg";

export default function Login() {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const navigate = useNavigate();

    const handleLogin = async (e?: React.FormEvent) => {
        e?.preventDefault();

        if (!username.trim() || !password.trim()) {
            setError("Enter username and password");
            return;
        }

        try {
            setLoading(true);
            setError("");

            const res = await loginApi({ username, password });

            localStorage.setItem("token", res.accessToken);
            if (res.refreshToken) {
                localStorage.setItem("refreshToken", res.refreshToken);
            }
            localStorage.setItem("user", JSON.stringify(res.user));

            navigate("/");
        } catch (err: any) {
            setError(
                err?.response?.data?.message || "Invalid username or password"
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="relative min-h-screen bg-gradient-to-br from-[#3155E8] via-[#2F5BE8] to-[#1B39A8] flex items-center justify-center p-4 font-sans overflow-hidden">
            {/* soft light shapes behind the card */}
            <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-white/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-28 -right-16 h-80 w-80 rounded-full bg-[#8FB4FF]/30 blur-3xl" />

            <div className="relative w-full max-w-sm bg-white/95 backdrop-blur rounded-3xl shadow-2xl shadow-[#0B1B4D]/40 border border-white/40 p-7 space-y-5">
                {/* HEADER */}
                <div className="text-center">
                    <div className="w-16 h-16 rounded-2xl bg-white mx-auto flex items-center justify-center shadow-lg border border-[#DEE7FF]">
                        <img
                            src={logo}
                            alt="Karrali Logo"
                            className="h-10 w-10 object-contain"
                        />
                    </div>
                    <h1 className="text-xl font-bold mt-3 text-[#0F1B33]">
                        Cashier Login
                    </h1>
                    <p className="text-[13px] text-[#64719A] mt-0.5">
                        Karrali POS Terminal
                    </p>
                </div>

                {/* FORM */}
                <form onSubmit={handleLogin} className="space-y-3">
                    <div>
                        <label className="text-[12px] font-semibold text-[#55628A] uppercase tracking-wider">
                            Username
                        </label>
                        <input
                            type="text"
                            autoFocus
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="Enter username"
                            className="w-full mt-1 border border-black/10 bg-[#F4F7FF] p-3 rounded-xl text-[14px] outline-none focus:ring-2 focus:ring-[#2F5BE8]/30 focus:border-[#2F5BE8] transition"
                        />
                    </div>

                    <div>
                        <label className="text-[12px] font-semibold text-[#55628A] uppercase tracking-wider">
                            Password
                        </label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter password"
                            className="w-full mt-1 border border-black/10 bg-[#F4F7FF] p-3 rounded-xl text-[14px] outline-none focus:ring-2 focus:ring-[#2F5BE8]/30 focus:border-[#2F5BE8] transition"
                        />
                    </div>

                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-600 text-[13px] px-3 py-2 rounded-xl">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-gradient-to-r from-[#2F5BE8] to-[#5B7CFF] hover:from-[#2447C7] hover:to-[#4A69F0] text-white p-3.5 rounded-xl font-semibold tracking-wide transition shadow-lg shadow-[#2F5BE8]/30 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        {loading ? "Logging in..." : "Login"}
                    </button>
                </form>

                <p className="text-center text-[11px] text-[#8A97B8]">
                    Secure POS Access Only
                </p>
            </div>
        </div>
    );
}