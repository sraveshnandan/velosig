"use client";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Shield } from "lucide-react";

export function SecurityTab() {
  return (
    <div className="app-panel p-6 space-y-6">
      <h2 className="text-lg font-medium tracking-[-0.02em] flex items-center gap-2">
        <Shield className="size-5" /> Security
      </h2>
      <Separator />

      <div className="space-y-4">
        <div className="flex items-center justify-between p-4 rounded-lg border">
          <div>
            <p className="font-medium">Two-Factor Authentication</p>
            <p className="text-sm text-muted-foreground">Add an extra layer of security to your account</p>
          </div>
          <Button variant="outline">Enable 2FA</Button>
        </div>

        <div className="flex items-center justify-between p-4 rounded-lg border">
          <div>
            <p className="font-medium">Password</p>
            <p className="text-sm text-muted-foreground">Change your password</p>
          </div>
          <Button variant="outline">Change Password</Button>
        </div>

        <div className="flex items-center justify-between p-4 rounded-lg border">
          <div>
            <p className="font-medium">Active Sessions</p>
            <p className="text-sm text-muted-foreground">Manage your logged-in devices</p>
          </div>
          <Button variant="outline">View Sessions</Button>
        </div>
      </div>
    </div>
  );
}