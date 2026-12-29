import { Suspense } from "react";
import { HomeFinanceKpisSkeleton } from "@/components/domain/HomeFinanceKpis";
import {
  HomeFinanceKpisSection,
  HomeTodayBody,
  HomeTodayBodySkeleton,
  HomeTodayHeader,
  HomeTodayHeaderSkeleton,
} from "@/components/domain/HomeTodaySections";
import { getProfile } from "@/lib/auth/server";
import { homeTodayYmd } from "@/lib/home/home-greeting";

export default async function Page() {
  const profile = await getProfile();
  const isAdmin = profile?.role === "admin";
  const personId = profile?.personId ?? null;
  const asOf = homeTodayYmd();
  const competenceYm = asOf.slice(0, 7);

  return (
    <>
      <Suspense fallback={<HomeTodayHeaderSkeleton />}>
        <HomeTodayHeader
          isAdmin={isAdmin}
          personId={personId}
          userEmail={profile?.user.email}
        />
      </Suspense>

      {isAdmin ? (
        <Suspense fallback={<HomeFinanceKpisSkeleton />}>
          <HomeFinanceKpisSection
            isAdmin={isAdmin}
            personId={personId}
            asOf={asOf}
            competenceYm={competenceYm}
          />
        </Suspense>
      ) : null}

      <Suspense fallback={<HomeTodayBodySkeleton />}>
        <HomeTodayBody isAdmin={isAdmin} personId={personId} />
      </Suspense>
    </>
  );
}