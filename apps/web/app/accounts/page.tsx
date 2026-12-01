
"use client"

import { useState } from "react"

export default function AccountsPage() {
  // Store the user's form information.
  const [isLogin, setIsLogin] = useState(true)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")

  // Handle form submission.
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!email || !password || (!isLogin && !name)) {
      alert("Please fill in all required fields.")
      return
    }

    alert(isLogin ? "Login form submitted!" : "Registration form submitted!")
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-gray-100 p-6">
      <div className="w-full max-w-md rounded-xl bg-white p-8 shadow-lg">
        <h1 className="mb-2 text-2xl font-bold text-gray-900">
          {isLogin ? "Welcome Back" : "Create Account"}
        </h1>

        <p className="mb-6 text-gray-500">
          {isLogin
            ? "Log in to access your trips."
            : "Register to start planning your trips."}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <input
              className="w-full rounded-lg border p-3 text-gray-900"
              placeholder="Full Name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          )}

          <input
            className="w-full rounded-lg border p-3 text-gray-900"
            type="email"
            placeholder="Email Address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          <input
            className="w-full rounded-lg border p-3 text-gray-900"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />

          <button
            type="submit"
            className="w-full rounded-lg bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700"
          >
            {isLogin ? "Log In" : "Register"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-600">
          {isLogin ? "Don't have an account?" : "Already have an account?"}
          <button
            type="button"
            className="ml-2 font-semibold text-blue-600"
            onClick={() => setIsLogin(!isLogin)}
          >
            {isLogin ? "Sign Up" : "Log In"}
          </button>
        </p>
      </div>
    </main>
  )
}
