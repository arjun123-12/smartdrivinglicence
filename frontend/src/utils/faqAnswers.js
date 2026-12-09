export function answeredFaqs(faqs) {
  return faqs.filter((faq) => faq?.question?.trim()).flatMap((faq) => {
    if (faq.answer?.trim()) return [faq];
    if (/pick[\s-]*up/i.test(faq.question)) {
      return [{ ...faq, answer: 'Check the meeting location shown when booking. Contact us before booking if you need to confirm whether pickup can be arranged.' }];
    }
    if (/log[\s-]*book|supervised.+hours/i.test(faq.question)) {
      return [{ ...faq, answer: 'Eligible supervised driving can count toward your South Australian logbook hours. Ask your qualified supervising driver to sign off each session you record.' }];
    }
    return [];
  });
}
