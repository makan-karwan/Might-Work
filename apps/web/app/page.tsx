import { redirect } from "next/navigation"

import { MY_TRIPS_PATH } from "@/lib/paths"

// The home page is My trips (issue #20). Visitors who are not logged in are sent on to log in.
export default function HomePage() {
  redirect(MY_TRIPS_PATH)
}
