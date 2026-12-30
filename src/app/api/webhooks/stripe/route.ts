import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getStripe } from "@/lib/stripe";
import { confirmPaidBooking } from "@/lib/confirm-booking";
import Stripe from "stripe";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const stripe = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  const body = await req.text();
  const signature = req.headers.get("stripe-signature");

  let event: Stripe.Event;

  try {
    if (!webhookSecret || !signature) {
      // Allow local testing without webhook secret only in development
      if (process.env.NODE_ENV === "development" && !webhookSecret) {
        event = JSON.parse(body) as Stripe.Event;
      } else {
        return NextResponse.json({ error: "Missing webhook secret" }, { status: 400 });
      }
    } else {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    }
  } catch (err) {
    console.error("[webhook] signature", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const bookingId = session.metadata?.bookingId;

    if (!bookingId) {
      console.error("[webhook] no bookingId in metadata");
      return NextResponse.json({ received: true });
    }

    const booking = await confirmPaidBooking(bookingId, session);
    if (!booking) {
      console.error("[webhook] booking not found", bookingId);
    }
  }

  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    const bookingId = session.metadata?.bookingId;
    if (bookingId) {
      await prisma.booking.updateMany({
        where: { id: bookingId, paymentStatus: "PENDING" },
        data: { paymentStatus: "FAILED" },
      });
    }
  }

  return NextResponse.json({ received: true });
}
