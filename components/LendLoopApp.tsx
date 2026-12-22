"use client";

import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { getErrorMessage } from "@/lib/errors";
import { AdminTab } from "./AdminTab";
import { AllToolsTab } from "./AllToolsTab";
import { IncomingRequestsTab } from "./IncomingRequestsTab";
import { MyListingsTab } from "./MyListingsTab";
import { MyRequestsTab } from "./MyRequestsTab";
import { TrustedBadge } from "./StatusBadge";

type TabId = "allTools" | "myListings" | "myRequests" | "incomingRequests" | "admin";

export function LendLoopApp() {
  const syncUser = useMutation(api.users.syncUser);
  const [synced, setSynced] = useState(false);
  const [syncError, setSyncError] = useState("");

  const runSync = useCallback(async () => {
    setSyncError("");
    try {
      await syncUser({});
      setSynced(true);
    } catch (err) {
      setSyncError(getErrorMessage(err));
    }
  }, [syncUser]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await syncUser({});
        if (!cancelled) {
          setSynced(true);
        }
      } catch (err) {
        if (!cancelled) {
          setSyncError(getErrorMessage(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [syncUser]);

  if (syncError) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-900 dark:bg-rose-950/40">
        <p className="text-sm font-medium text-rose-800 dark:text-rose-200">
          Could not initialize your account
        </p>
        <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
          {syncError}
        </p>
        <button
          type="button"
          onClick={runSync}
          className="mt-4 cursor-pointer rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!synced) {
    return (
      <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
        Setting up your account...
      </p>
    );
  }

  return <LendLoopDashboard />;
}

function LendLoopDashboard() {
  const me = useQuery(api.users.getMe);
  const [activeTab, setActiveTab] = useState<TabId>("allTools");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  function handleError(message: string) {
    setErrorMessage(message);
    if (message) {
      setSuccessMessage("");
    }
  }

  function handleSuccess(message: string) {
    setSuccessMessage(message);
    if (message) {
      setErrorMessage("");
    }
  }

  function switchTab(tab: TabId) {
    setActiveTab(tab);
    setErrorMessage("");
    setSuccessMessage("");
  }

  if (me === undefined) {
    return (
      <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
        Loading your profile...
      </p>
    );
  }

  if (me === null) {
    return (
      <p className="text-center text-sm text-amber-600 dark:text-amber-400">
        Profile not available. Please refresh the page.
      </p>
    );
  }

  const isAdmin = me.role === "admin";
  const currentTab: TabId =
    activeTab === "admin" && !isAdmin ? "allTools" : activeTab;

  const tabs: { id: TabId; label: string }[] = [
    { id: "allTools", label: "All tools" },
    { id: "myListings", label: "My listings" },
    { id: "myRequests", label: "My requests" },
    { id: "incomingRequests", label: "Incoming requests" },
    ...(isAdmin ? [{ id: "admin" as const, label: "Admin" }] : []),
  ];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Welcome, {me.name}
            </h1>
            {me.trustedLender && <TrustedBadge />}
            {isAdmin && (
              <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
                Admin
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Borrow what you need, lend what you love.
          </p>
        </div>
      </div>

      <nav
        aria-label="Dashboard tabs"
        className="flex gap-1 overflow-x-auto border-b border-zinc-200 pb-px dark:border-zinc-800"
      >
        {tabs.map((tab) => {
          const isActive = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              className={`shrink-0 cursor-pointer border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage("")}
            className="shrink-0 cursor-pointer text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-start justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <span>{successMessage}</span>
          <button
            type="button"
            onClick={() => setSuccessMessage("")}
            className="shrink-0 cursor-pointer text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div>
        {currentTab === "allTools" && (
          <AllToolsTab
            currentUserId={me._id}
            onError={handleError}
            onSuccess={handleSuccess}
          />
        )}
        {currentTab === "myListings" && (
          <MyListingsTab onError={handleError} onSuccess={handleSuccess} />
        )}
        {currentTab === "myRequests" && <MyRequestsTab />}
        {currentTab === "incomingRequests" && (
          <IncomingRequestsTab
            onError={handleError}
            onSuccess={handleSuccess}
          />
        )}
        {currentTab === "admin" && isAdmin && (
          <AdminTab onError={handleError} onSuccess={handleSuccess} />
        )}
      </div>
    </div>
  );
}
