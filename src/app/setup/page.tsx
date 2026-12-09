"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";

export default function SetupPage() {

  const router = useRouter();

  const [fullName, setFullName] =
    useState("");

  const [branch, setBranch] =
    useState("CSE");

  const [year, setYear] =
    useState("");

  const [bio, setBio] =
    useState("");

  const [interests, setInterests] =
    useState("");

  const [friendshipOpen, setFriendshipOpen] =
    useState(true);

  const [chaiOpen, setChaiOpen] =
    useState(false);

  async function saveProfile() {

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    alert("User not found");
    return;
  }

  const cleanText = (text: string) =>
    text.replace(/<[^>]*>?/gm, "").trim();

  // Validation
  if (!fullName.trim()) {
    alert("Full Name required");
    return;
  }

  if (fullName.length > 50) {
    alert("Name too long");
    return;
  }

  if (bio.length > 300) {
    alert("Bio max 300 characters");
    return;
  }

 const validYears = [
  "2019", "2020", "2021", "2022",
  "2023", "2024", "2025", "2026",
  "2027", "2028", "2029", "2030",
  "2031", "2032", "2033"
];

if (!validYears.includes(year)) {
  alert("Select valid passing year");
  return;
}

  const { error } = await supabase
    .from("profiles")
    .upsert({
      id: user.id,
      email: user.email,

      full_name: cleanText(fullName),
      branch: cleanText(branch),
      year: cleanText(year),
      bio: cleanText(bio),
      interests: cleanText(interests),

      open_for_friendship: friendshipOpen,
      open_for_chai: chaiOpen,
    });

  if (error) {
    alert(error.message);
  } else {
    router.push("/feed");
  }
}
  return (
    <div className="min-h-screen bg-[#0b071d] flex items-center justify-center p-6">

      <div className="w-full max-w-[700px] bg-[#17122b] rounded-[40px] p-8 text-white">

        <h1 className="text-5xl font-bold">
          Complete Profile ✨
        </h1>

        <div className="mt-8 space-y-5">

          <input
            placeholder="Full Name"
            value={fullName}
            maxLength={50}
            onChange={(e) =>
              setFullName(e.target.value)
            }
            className="w-full bg-[#241b3d] rounded-2xl px-5 py-4 outline-none"
          />
           <select
              value={branch}
              onChange={(e) =>
                setBranch(e.target.value)
              }
              aria-placeholder="branch"
              className="w-full bg-[#241b3d] rounded-2xl px-5 py-4 outline-none"
            >
              <option>CSE</option>
              <option>IT</option>
              <option>CSD</option>
               <option>CST</option>
                <option>CSBS</option>
               <option>CIVIL ENG.</option>
                <option>MECH.ENG.</option>
                <option>Electrical ENG. </option>
                 <option>ELECTRONICS ENG. </option>
                  <option>ELECTRONICS & TELECOM. </option>
                  <option>CHEMICAL ENG. </option>
                   <option>IOT(IT) </option>
                    <option>AI&ML </option>
                     <option>IOT(EE) </option>
                      <option>AIDS</option>
                       <option>MATHEMATICS &COMP. </option>
                        <option>AUTOMOBILE </option>
                         <option>ARCHITECTURE </option>
                          <option>OTHER</option>
            </select>

         

         <select
  value={year}
  onChange={(e) => setYear(e.target.value)}
  className="w-full bg-[#241b3d] rounded-2xl px-5 py-4 outline-none"
>
 <option value=""disabled>Select Expected Passing Year</option>
 <option value="2019">2019</option>
 <option value="2020">2020</option>
 <option value="2021">2021</option>
 <option value="2022">2022</option>
 <option value="2023">2023</option>
 <option value="2024">2024</option>
 <option value="2025">2025</option>
 <option value="2026">2026</option>
  <option value="2027">2027</option>
  <option value="2028">2028</option>
  <option value="2029">2029</option>
  <option value="2030">2030</option>
  <option value="2031">2031</option>
  <option value="2032">2032</option>
  <option value="2033">2033</option>
</select>

          <textarea
            placeholder="Bio"
            value={bio}
            maxLength={300}
            onChange={(e) =>
              setBio(e.target.value)
            }
            className="w-full h-[120px] bg-[#241b3d] rounded-2xl px-5 py-4 outline-none"
          />

          <input
            placeholder="music, coding, anime"
            value={interests}
            maxLength={200}
            onChange={(e) =>
              setInterests(
                e.target.value
              )
            }
            className="w-full bg-[#241b3d] rounded-2xl px-5 py-4 outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-5 mt-8">

          <button
            onClick={() =>
              setFriendshipOpen(
                !friendshipOpen
              )
            }
            className={`p-5 rounded-3xl ${
              friendshipOpen
                ? "bg-green-500"
                : "bg-[#241b3d]"
            }`}
          >
            Friendship Mode 💜
          </button>

          <button
            onClick={() =>
              setChaiOpen(!chaiOpen)
            }
            className={`p-5 rounded-3xl ${
              chaiOpen
                ? "bg-orange-500"
                : "bg-[#241b3d]"
            }`}
          >
            Open for Chai ☕
          </button>
        </div>

        <button
          onClick={saveProfile}
          className="w-full mt-8 bg-gradient-to-r from-purple-600 to-pink-500 py-4 rounded-2xl font-semibold"
        >
          Enter MITS-Mate 🚀
        </button>
      </div>
    </div>
  );
}