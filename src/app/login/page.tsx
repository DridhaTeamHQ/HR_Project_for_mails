import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in · HR Portal",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="flex w-full max-w-sm flex-col items-center gap-8">
        <div className="rounded-2xl bg-white p-3">
          <Image src="/letter/logo.png" alt="Dridha Technologies" width={72} height={69} priority />
        </div>
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="text-xl">HR Portal</CardTitle>
            <CardDescription>Sign in to send internship completion letters.</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense>
              <LoginForm />
            </Suspense>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
