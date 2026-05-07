"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRegisterMutation } from "@/store/api/authApi";
import { setCredentials } from "@/store/slices/authSlice";
import { setCurrentTenant } from "@/store/slices/tenantSlice";
import { useAppDispatch } from "@/hooks/useAppDispatch";

const schema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Valid email required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  businessName: z.string().min(2, "Business name required"),
  slug: z
    .string()
    .min(3, "At least 3 characters")
    .max(63)
    .regex(/^[a-z0-9-]+$/, "Only lowercase letters, numbers, and hyphens"),
  plan: z.enum(["FREE", "BASIC", "PRO"]).default("FREE"),
});

type FormData = z.infer<typeof schema>;

export default function RegisterPage() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [register, { isLoading }] = useRegisterMutation();

  const {
    register: formRegister,
    handleSubmit,
    formState: { errors },
    setError,
    watch,
    setValue,
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { plan: "FREE" },
  });

  // Auto-generate slug from business name
  function handleBusinessNameChange(e: React.ChangeEvent<HTMLInputElement>) {
    const slug = e.target.value
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 63);
    setValue("slug", slug);
  }

  async function onSubmit(data: FormData) {
    try {
      const result = await register(data).unwrap();
      dispatch(setCredentials({ user: result.user, accessToken: result.accessToken }));
      if (result.tenant) dispatch(setCurrentTenant(result.tenant));
      router.push("/onboarding");
    } catch (err: any) {
      const message = err?.data?.error ?? "Registration failed. Please try again.";
      setError("root", { message });
    }
  }

  const plans = [
    { id: "FREE", label: "Free", price: "$0/mo", features: "Up to 50 bookings/month" },
    { id: "BASIC", label: "Basic", price: "$29/mo", features: "Up to 500 bookings/month" },
    { id: "PRO", label: "Pro", price: "$79/mo", features: "Unlimited bookings" },
  ] as const;

  const selectedPlan = watch("plan");

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <Link href="/" className="font-bold text-2xl tracking-tight text-purple-600">
            JSKLR
          </Link>
          <h1 className="text-2xl font-bold mt-6 mb-2 text-slate-900">Create your booking page</h1>
          <p className="text-slate-500">Get started in under 2 minutes</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Your name</label>
                <input
                  {...formRegister("name")}
                  className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="Jane Smith"
                />
                {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
                <input
                  {...formRegister("email")}
                  type="email"
                  className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="you@example.com"
                />
                {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
              <input
                {...formRegister("password")}
                type="password"
                className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder="At least 8 characters"
              />
              {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Business name</label>
              <input
                {...formRegister("businessName")}
                onChange={(e) => {
                  formRegister("businessName").onChange(e);
                  handleBusinessNameChange(e);
                }}
                className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder="Acme Barbers"
              />
              {errors.businessName && <p className="text-red-500 text-xs mt-1">{errors.businessName.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Your booking URL</label>
              <div className="flex rounded-lg border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-purple-500">
                <span className="bg-slate-50 border-r border-slate-300 px-3 py-2.5 text-sm text-slate-500 shrink-0">
                  jsklr.com/
                </span>
                <input
                  {...formRegister("slug")}
                  className="flex-1 px-3 py-2.5 text-sm focus:outline-none"
                  placeholder="acme-barbers"
                />
              </div>
              {errors.slug && <p className="text-red-500 text-xs mt-1">{errors.slug.message}</p>}
            </div>

            {/* Plan selection */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Choose a plan</label>
              <div className="grid grid-cols-3 gap-3">
                {plans.map((plan) => (
                  <label
                    key={plan.id}
                    className={`cursor-pointer rounded-xl border-2 p-3 text-center transition-all ${
                      selectedPlan === plan.id
                        ? "border-purple-500 bg-purple-50"
                        : "border-slate-200 hover:border-purple-300"
                    }`}
                  >
                    <input
                      type="radio"
                      value={plan.id}
                      {...formRegister("plan")}
                      className="sr-only"
                    />
                    <div className="font-semibold text-sm">{plan.label}</div>
                    <div className="text-purple-600 font-bold text-sm">{plan.price}</div>
                    <div className="text-slate-500 text-xs mt-1">{plan.features}</div>
                  </label>
                ))}
              </div>
            </div>

            {errors.root && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-600">
                {errors.root.message}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-medium py-3 rounded-lg transition-colors"
            >
              {isLoading ? "Creating your account..." : "Create my booking page →"}
            </button>
          </form>

          <p className="text-center text-sm text-slate-500 mt-6">
            Already have an account?{" "}
            <Link href="/login" className="text-purple-600 font-medium hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
