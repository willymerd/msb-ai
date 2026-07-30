"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type SettingsModalProps = {
    isOpen: boolean;
    onClose: () => void;
    workspaceMode: "msb" | "general";
    mainDatabases: string;
    msbTemplateUrl: string;
    userCustomNarrative: string;
    onSave: (config: {
        workspaceMode: "msb" | "general";
        mainDatabases: string;
        msbTemplateUrl: string;
        userCustomNarrative: string;
    }) => void;
    onResync: () => void;
};

export function SettingsModal({
    isOpen,
    onClose,
    workspaceMode: initialMode,
    mainDatabases: initialDatabases,
    msbTemplateUrl: initialUrl,
    userCustomNarrative: initialNarrative,
    onSave,
    onResync
}: SettingsModalProps) {
    const [mode, setMode] = useState(initialMode);
    const [databases, setDatabases] = useState(initialDatabases);
    const [url, setUrl] = useState(initialUrl);
    const [narrative, setNarrative] = useState(initialNarrative);
    const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    async function handleSave() {
        setIsSaving(true);
        try {
            onSave({
                workspaceMode: mode,
                mainDatabases: databases,
                msbTemplateUrl: url,
                userCustomNarrative: narrative
            });
            onClose();
        } finally {
            setIsSaving(false);
        }
    }

    if (!isOpen) {
        return null;
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-6 shadow-xl">
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-semibold">Settings ⚙️</h2>
                    <button
                        onClick={onClose}
                        className="text-zinc-400 hover:text-zinc-600"
                    >
                        ✕
                    </button>
                </div>

                <div className="space-y-4">
                    {/* Workspace Mode */}
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-zinc-700">
                            Workspace Mode
                        </label>
                        <select
                            value={mode}
                            onChange={(e) => setMode(e.target.value as "msb" | "general")}
                            className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
                        >
                            <option value="msb">🎯 MSB User</option>
                            <option value="general">📝 General User</option>
                        </select>
                    </div>

                    {/* Main Databases */}
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-zinc-700">
                            Main Databases
                        </label>
                        <input
                            type="text"
                            value={databases}
                            onChange={(e) => setDatabases(e.target.value)}
                            placeholder="e.g., Projects, Notes, Tasks..."
                            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
                        />
                        <p className="text-xs text-zinc-500">
                            Database utama yang AI akan prioritaskan untuk menjawab pertanyaan
                        </p>
                    </div>

                    {/* Re-sync Button */}
                    <div className="border-t border-zinc-200 pt-4">
                        <Button variant="outline" className="w-full" onClick={onResync}>
                            🔄 Re-sync Notion Data
                        </Button>
                        <p className="mt-1 text-xs text-zinc-500">
                            Sync ulang jika ada perubahan di Notion
                        </p>
                    </div>

                    {/* Advanced Options (Collapsed) */}
                    <div className="border-t border-zinc-200 pt-4">
                        <button
                            onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
                            className="flex w-full items-center justify-between text-sm font-medium text-zinc-700"
                        >
                            <span>Advanced Options</span>
                            <span>{isAdvancedOpen ? "▼" : "▶"}</span>
                        </button>

                        {isAdvancedOpen && (
                            <div className="mt-3 space-y-4">
                                {/* MSB Template URL */}
                                <div className="space-y-2">
                                    <label className="text-sm text-zinc-600">
                                        MSB Template URL
                                    </label>
                                    <input
                                        type="text"
                                        value={url}
                                        onChange={(e) => setUrl(e.target.value)}
                                        placeholder="https://..."
                                        className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
                                    />
                                </div>

                                {/* Custom Narrative */}
                                <div className="space-y-2">
                                    <label className="text-sm text-zinc-600">
                                        Custom AI Instructions
                                    </label>
                                    <Textarea
                                        value={narrative}
                                        onChange={(e) => setNarrative(e.target.value)}
                                        placeholder="Describe your workflow to help AI understand better..."
                                        rows={4}
                                        className="text-sm"
                                    />
                                    <p className="text-xs text-zinc-500">
                                        Instruksi tambahan untuk AI saat menjawab pertanyaan
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="mt-6 flex gap-2">
                    <Button variant="outline" onClick={onClose} className="flex-1">
                        Cancel
                    </Button>
                    <Button onClick={handleSave} disabled={isSaving} className="flex-1">
                        {isSaving ? "Saving..." : "Save"}
                    </Button>
                </div>
            </div>
        </div>
    );
}
