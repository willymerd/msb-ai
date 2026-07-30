"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

type OnboardingModalProps = {
  isOpen: boolean;
  onComplete: (config: {
    workspaceMode: "msb" | "general";
    mainDatabases: string;
  }) => void;
};

export function OnboardingModal({ isOpen, onComplete }: OnboardingModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [workspaceMode, setWorkspaceMode] = useState<"msb" | "general">("msb");
  const [mainDatabases, setMainDatabases] = useState("");
  const [isStarting, setIsStarting] = useState(false);

  function handleContinue() {
    if (workspaceMode === "msb") {
      // MSB user - kita sudah tahu strukturnya, langsung sync
      setIsStarting(true);
      onComplete({
        workspaceMode: "msb",
        mainDatabases: "Areas, Projects, Tasks, Notes, Links"
      });
    } else {
      // General user - tanya database utama
      setStep(2);
    }
  }

  function handleStartSync() {
    setIsStarting(true);
    onComplete({
      workspaceMode,
      mainDatabases: mainDatabases.trim() || "Semua database"
    });
  }

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-6 shadow-xl">
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold">Welcome to MSB AI! 🧠</h2>
              <p className="mt-1 text-sm text-zinc-600">
                Chat with your Notion second brain, powered by Gemini.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-zinc-700">
                How is your Notion organized?
              </p>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-200 p-3 hover:bg-zinc-50">
                <input
                  type="radio"
                  name="workspaceMode"
                  value="msb"
                  checked={workspaceMode === "msb"}
                  onChange={() => setWorkspaceMode("msb")}
                  className="mt-0.5"
                />
                <div>
                  <p className="font-medium">🎯 I use MSB Template</p>
                  <p className="text-xs text-zinc-500">
                    Areas, Projects, Tasks, Notes structure
                  </p>
                </div>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-200 p-3 hover:bg-zinc-50">
                <input
                  type="radio"
                  name="workspaceMode"
                  value="general"
                  checked={workspaceMode === "general"}
                  onChange={() => setWorkspaceMode("general")}
                  className="mt-0.5"
                />
                <div>
                  <p className="font-medium">📝 My own structure</p>
                  <p className="text-xs text-zinc-500">
                    Custom setup or no specific system
                  </p>
                </div>
              </label>
            </div>

            <Button onClick={handleContinue} className="w-full" disabled={isStarting}>
              {isStarting ? "Starting..." : "Continue"}
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold">Quick Setup 📋</h2>
              <p className="mt-1 text-sm text-zinc-600">
                Help AI understand your workspace better.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-zinc-700">
                What are your main databases? (optional)
              </label>
              <input
                type="text"
                value={mainDatabases}
                onChange={(e) => setMainDatabases(e.target.value)}
                placeholder="e.g., Projects, Notes, Tasks..."
                className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none"
              />
              <p className="text-xs text-zinc-500">
                Sebutkan 2-5 database yang paling sering kamu pakai.
                Kosongkan jika tidak yakin, bisa diisi nanti.
              </p>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(1)} className="flex-1">
                Back
              </Button>
              <Button onClick={handleStartSync} className="flex-1" disabled={isStarting}>
                {isStarting ? "Starting..." : "Start Sync"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
