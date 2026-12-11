"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { User } from "lucide-react";
import type { User as DbUser } from "@/lib/plans";

interface ProfileTabProps {
  user: DbUser | null;
}

export function ProfileTab({ user }: ProfileTabProps) {
  return (
    <div className="app-panel p-6 space-y-6">
      <h2 className="text-lg font-medium tracking-[-0.02em] flex items-center gap-2">
        <User className="size-5" /> Profile
      </h2>
      <Separator />
      <div className="flex items-center gap-4">
        <Avatar className="size-16">
          <AvatarImage src={user?.image ?? undefined} alt="" />
          <AvatarFallback className="text-xl font-medium">
            {user?.name?.charAt(0).toUpperCase() ?? user?.email?.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <p className="text-lg font-medium truncate">{user?.name ?? "User"}</p>
          <p className="text-sm text-muted-foreground truncate">{user?.email}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-1">Name</label>
          <p className="text-sm">{user?.name ?? "Not set"}</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-1">Email</label>
          <p className="text-sm">{user?.email}</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-1">Plan</label>
          <p className="text-sm capitalize">Free</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-1">Member since</label>
          <p className="text-sm">Unknown</p>
        </div>
      </div>
    </div>
  );
}