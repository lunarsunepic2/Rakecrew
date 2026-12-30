import type Stripe from "stripe";
import { prisma } from "./db";
import { sendBookingConfirmationEmails } from "./email";
import { generateBookingReference } from "./pricing";

/**
 * Mark a paid booking as confirmed and email the customer once.
 *
 * The Stripe webhook and the success page can both get here for the same
 * payment, in any order or at the same time. The conditional update lets only
 * one of them claim the booking, and only that one sends the emails.
 */
export async function confirmPaidBooking(
  bookingId: string,
  session: Stripe.Checkout.Session
) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) return null;

  const amountPaid = session.amount_total ?? 0;
  const paymentStatus =
    booking.paymentType === "full" || amountPaid >= booking.totalAmountPence
      ? "PAID"
      : "PARTIALLY_PAID";

  const claim = await prisma.booking.updateMany({
    where: { id: bookingId, paymentStatus: { in: ["PENDING", "FAILED"] } },
    data: {
      reference: booking.reference || generateBookingReference(),
      status: "CONFIRMED",
      paymentStatus,
      amountPaidPence: amountPaid,
      remainingPence:
        paymentStatus === "PAID"
          ? 0
          : Math.max(0, booking.totalAmountPence - amountPaid),
      stripePaymentId:
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id || null,
      paidAt: new Date(),
    },
  });

  const current = await prisma.booking.findUniqueOrThrow({
    where: { id: bookingId },
  });

  if (claim.count === 1) {
    try {
      await sendBookingConfirmationEmails({
        ...current,
        reference: current.reference!,
      });
    } catch (err) {
      console.error("[booking] confirmation email failed", bookingId, err);
    }
  }

  return current;
}
