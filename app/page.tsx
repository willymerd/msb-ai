"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { OnboardingModal } from "@/components/OnboardingModal";
import { SettingsModal } from "@/components/SettingsModal";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type Source = {
  title: string;
  url: string;
};

type SyncStatus = {
  phase: "idle" | "running" | "completed" | "failed";
  processedPages: number;
  syncedPages: number;
  updatedPages: number;
  totalPages: number;
  error: string | null;
};

type MappingConfig = {
  workspaceMode: "msb" | "general";
  isOnboardingComplete: boolean;
  mainDatabases: string;
  msbTemplateUrl: string;
  userCustomNarrative: string;
  updatedAt: string;
};

export default function Page() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string>("");
  const [sources, setSources] = useState<Source[]>([]);
  const [mapping, setMapping] = useState<MappingConfig>({
    workspaceMode: "msb",
    isOnboardingComplete: false,
    mainDatabases: "",
    msbTemplateUrl: "",
    userCustomNarrative: "",
    updatedAt: ""
  });
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (!pollRef.current) {
      return;
    }

    clearInterval(pollRef.current);
    pollRef.current = null;
  }, []);

  const checkSyncStatus = useCallback(async () => {
    const response = await fetch("/api/sync-notion", { method: "GET" });
    const data = (await response.json()) as SyncStatus;

    if (!response.ok) {
      throw new Error("Gagal cek status sync");
    }

    if (data.phase === "running") {
      setIsSyncing(true);
      if (data.totalPages > 0) {
        setSyncMessage(
          `Sync berjalan: ${data.processedPages}/${data.totalPages} halaman (${data.syncedPages} sukses, ${data.updatedPages} update)`
        );
      } else {
        setSyncMessage("Sync berjalan: mengambil halaman dari Notion...");
      }
      return;
    }

    if (data.phase === "completed") {
      setIsSyncing(false);
      setSyncMessage(
        `Sync selesai: ${data.syncedPages} halaman (${data.updatedPages} di-update)`
      );
      stopPolling();
      return;
    }

    if (data.phase === "failed") {
      setIsSyncing(false);
      setSyncMessage(`Sync gagal: ${data.error ?? "Unknown error"}`);
      stopPolling();
      return;
    }

    setIsSyncing(false);
    stopPolling();
  }, [stopPolling]);

  const loadMapping = useCallback(async () => {
    try {
      const response = await fetch("/api/mapping", { method: "GET" });
      const data = (await response.json()) as MappingConfig;

      if (!response.ok) {
        throw new Error("Gagal mengambil mapping");
      }

      setMapping(data);

      // Show onboarding if not complete
      if (!data.isOnboardingComplete) {
        setShowOnboarding(true);
      }
    } catch {
      // If error, show onboarding
      setShowOnboarding(true);
    }
  }, []);

  useEffect(() => {
    void checkSyncStatus();
    void loadMapping();

    return () => {
      stopPolling();
    };
  }, [checkSyncStatus, loadMapping, stopPolling]);

  async function onSyncNotion() {
    if (isSyncing) {
      return;
    }

    setIsSyncing(true);
    setSyncMessage("Memulai sync...");

    try {
      const response = await fetch("/api/sync-notion", { method: "POST" });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error ?? "Sync failed");
      }

      setSyncMessage("Sync berjalan: menyiapkan data...");
      stopPolling();
      pollRef.current = setInterval(() => {
        void checkSyncStatus();
      }, 1500);
      void checkSyncStatus();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      setIsSyncing(false);
      setSyncMessage(`Sync gagal: ${message}`);
      stopPolling();
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();

    const trimmed = question.trim();
    if (!trimmed || isSending) {
      return;
    }

    setIsSending(true);
    setQuestion("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error ?? "Request failed");
      }

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.answer ?? "No answer" }
      ]);
      setSources(Array.isArray(data.sources) ? data.sources : []);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Error: ${message}` }
      ]);
    } finally {
      setIsSending(false);
    }
  }

  async function handleOnboardingComplete(config: {
    workspaceMode: "msb" | "general";
    mainDatabases: string;
  }) {
    try {
      const response = await fetch("/api/mapping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceMode: config.workspaceMode,
          mainDatabases: config.mainDatabases,
          isOnboardingComplete: true
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error ?? "Failed to save");
      }

      setMapping(data.mapping);
      setShowOnboarding(false);

      // Auto-start sync after onboarding
      void onSyncNotion();
    } catch (error) {
      console.error("Failed to save onboarding:", error);
    }
  }

  async function handleSettingsSave(config: {
    workspaceMode: "msb" | "general";
    mainDatabases: string;
    msbTemplateUrl: string;
    userCustomNarrative: string;
  }) {
    try {
      const response = await fetch("/api/mapping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config)
      });

      const data = await response.json();
      if (response.ok) {
        setMapping(data.mapping);
      }
    } catch (error) {
      console.error("Failed to save settings:", error);
    }
  }

  return (
    <>
      <OnboardingModal
        isOpen={showOnboarding}
        onComplete={handleOnboardingComplete}
      />
      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        workspaceMode={mapping.workspaceMode}
        mainDatabases={mapping.mainDatabases}
        msbTemplateUrl={mapping.msbTemplateUrl}
        userCustomNarrative={mapping.userCustomNarrative}
        onSave={handleSettingsSave}
        onResync={onSyncNotion}
      />

      <main className="min-h-screen bg-zinc-100">
        <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-4 sm:px-6 lg:px-8">
          <header className="mb-4 flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-4 py-3">
            <div>
              <p className="text-sm font-medium">SecondNode</p>
              <p className="text-xs text-zinc-500">MSB AI</p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowSettings(true)}
              >
                ⚙️ Settings
              </Button>
              <div className="h-8 w-8 rounded-full border border-zinc-300 bg-zinc-100" />
            </div>
          </header>

          <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="space-y-3 pb-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CardTitle>Chat</CardTitle>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${mapping.workspaceMode === "msb"
                          ? "border-orange-200 bg-orange-50 text-orange-700"
                          : "border-zinc-200 bg-zinc-50 text-zinc-600"
                        }`}
                    >
                      {mapping.workspaceMode === "msb" ? "🎯 MSB Mode" : "📝 General"}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={onSyncNotion}
                    disabled={isSyncing}
                  >
                    {isSyncing ? "Syncing..." : "Sync Notion"}
                  </Button>
                </div>
                {syncMessage && <p className="text-xs text-zinc-600">{syncMessage}</p>}
              </CardHeader>
              <Separator />
              <CardContent className="flex h-[72vh] flex-col gap-3 p-4">
                <ScrollArea className="flex-1 rounded-md border border-zinc-200 bg-zinc-50 p-3">
                  <div className="space-y-3">
                    {messages.length === 0 && (
                      <p className="text-sm text-zinc-500">
                        Tanyakan sesuatu tentang second brain kamu.
                      </p>
                    )}
                    {messages.map((message, idx) => (
                      <div
                        key={`${message.role}-${idx}`}
                        className={`flex ${message.role === "user" ? "justify-end" : "justify-start"
                          }`}
                      >
                        <div
                          className={`max-w-[85%] rounded-md border px-3 py-2 text-sm ${message.role === "user"
                              ? "border-zinc-900 bg-zinc-900 text-white"
                              : "border-zinc-200 bg-white text-zinc-900"
                            }`}
                        >
                          <p className="mb-1 text-[11px] opacity-70">
                            {message.role === "user" ? "You" : "Assistant"}
                          </p>
                          {message.role === "assistant" ? (
                            <ReactMarkdown remarkPlugins={[remarkGfm]} className="chat-markdown">
                              {message.content}
                            </ReactMarkdown>
                          ) : (
                            <p className="whitespace-pre-wrap">{message.content}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>

                <form onSubmit={onSubmit} className="space-y-2">
                  <Textarea
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    placeholder="Ask from your Notion second brain..."
                    rows={2}
                  />
                  <div className="flex justify-end">
                    <Button type="submit" disabled={isSending || !question.trim()}>
                      {isSending ? "Sending..." : "Send"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <div className="space-y-4">
              {/* Workspace Info Card */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Workspace</CardTitle>
                </CardHeader>
                <Separator />
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-zinc-600">Mode</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${mapping.workspaceMode === "msb"
                        ? "bg-orange-100 text-orange-700"
                        : "bg-zinc-100 text-zinc-600"
                      }`}>
                      {mapping.workspaceMode === "msb" ? "🎯 MSB" : "📝 General"}
                    </span>
                  </div>
                  {mapping.mainDatabases && (
                    <div className="space-y-1">
                      <span className="text-sm text-zinc-600">Main DBs</span>
                      <p className="text-xs text-zinc-900">{mapping.mainDatabases}</p>
                    </div>
                  )}
                  {mapping.updatedAt && (
                    <p className="text-xs text-zinc-400">
                      Updated: {new Date(mapping.updatedAt).toLocaleDateString()}
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Sources Card */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Sources</CardTitle>
                </CardHeader>
                <Separator />
                <CardContent className="space-y-3 p-4 text-sm text-zinc-700">
                  {sources.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Referensi dari jawaban muncul di sini.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {sources.map((source, idx) => (
                        <div
                          key={`${source.url}-${idx}`}
                          className="rounded-md border border-zinc-200 p-2"
                        >
                          <p className="text-sm font-medium">{source.title || "Untitled"}</p>
                          <a
                            className="text-xs text-zinc-600 underline"
                            href={source.url || "#"}
                            target={source.url ? "_blank" : undefined}
                            rel={source.url ? "noreferrer" : undefined}
                          >
                            {source.url || "No URL"}
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
