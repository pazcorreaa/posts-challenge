import { redirect } from "next/navigation";

// The app has a single main page, so the root URL sends visitors to /posts.
export default function Home() {
  redirect("/posts");
}
