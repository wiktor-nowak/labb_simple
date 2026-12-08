import type { Metadata } from "next";
import LegalPageLayout from "../components/LegalPageLayout";

export const metadata: Metadata = {
  title: "Polityka prywatności",
  description: "Jakie dane zbiera LABB Studio i w jakim celu je przetwarza.",
  alternates: { canonical: "/polityka-prywatnosci" },
  robots: { index: false, follow: true },
};

const SECTIONS = [
  {
    heading: "Jakie dane zbieramy",
    body: [
      "Za pośrednictwem formularza kontaktowego zbieramy imię, numer telefonu oraz adres e-mail, a także treść wiadomości.",
      "Przy rezerwacji terminu w kalendarzu na stronie zbieramy dodatkowo wybrany termin, informację, czego potrzebujesz i jakie dodatkowe usługi wybierasz, oraz Twoją zgodę lub jej brak na kontakt telefoniczny.",
      "Nie zbieramy danych, które nie są niezbędne do obsługi zapytania lub rezerwacji.",
    ],
  },
  {
    heading: "Cel przetwarzania danych",
    body: [
      "Dane wykorzystywane są wyłącznie w celu obsługi zapytań, przygotowania oferty oraz realizacji rezerwacji studia.",
      "Dane z formularza rezerwacji służą do wstępnego zablokowania wybranego terminu, potwierdzenia lub odrzucenia rezerwacji i kontaktu w jej sprawie.",
    ],
  },
  {
    heading: "Podstawa prawna",
    body: [
      "Przetwarzanie danych odbywa się na podstawie zgody wyrażonej podczas wysyłania formularza, zgodnie z obowiązującymi przepisami o ochronie danych osobowych.",
      "Dane z formularza rezerwacji przetwarzamy także dlatego, że są potrzebne do podjęcia, na Twoje żądanie, działań przed zawarciem umowy najmu studia (art. 6 ust. 1 lit. b RODO).",
    ],
  },
  {
    heading: "Kalendarz Google i poczta Gmail",
    body: [
      "Rezerwacje studia prowadzimy w Kalendarzu Google. Po wysłaniu formularza rezerwacji Twoje dane (imię, adres e-mail, numer telefonu, wybrany termin, zakres usług i treść wiadomości) zapisujemy w wydarzeniu w naszym kalendarzu.",
      "Kalendarz nie jest publiczny. Inni odwiedzający stronę widzą wyłącznie, że dany termin jest zajęty, bez żadnych informacji o tym, kto go zarezerwował.",
      "Wiadomości związane z zapytaniami i rezerwacjami, w tym potwierdzenie przyjęcia zgłoszenia, wysyłamy i odbieramy przez pocztę Gmail.",
      "Dostawcą tych usług jest Google Ireland Limited (Gordon House, Barrow Street, Dublin 4, Irlandia), który przetwarza dane w naszym imieniu. Google może przetwarzać dane także poza Europejskim Obszarem Gospodarczym, w tym w Stanach Zjednoczonych. Takie przekazanie odbywa się na podstawie mechanizmów przewidzianych w RODO, w szczególności standardowych klauzul umownych lub decyzji Komisji Europejskiej w sprawie ram ochrony danych UE–USA (EU-US Data Privacy Framework).",
      "Więcej o tym, jak Google chroni dane: https://policies.google.com/privacy",
    ],
  },
  {
    heading: "Dane zapisywane w Twojej przeglądarce",
    body: [
      "Dopóki nie wyślesz formularza rezerwacji, wpisane w nim dane i wybrany w kalendarzu termin zapisujemy wyłącznie w pamięci Twojej przeglądarki (localStorage), żeby nie zginęły, gdy zmieniasz termin, przechodzisz na inną podstronę lub wrócisz na stronę później. W tym czasie nie trafiają do nas.",
      "Usuwamy je po wysłaniu formularza, a najpóźniej po 2 dniach od ostatniej zmiany. Możesz je też usunąć sam, czyszcząc dane tej strony w ustawieniach przeglądarki. Zgody na regulamin i politykę prywatności nie zapamiętujemy.",
      "Żeby chronić formularz rezerwacji przed spamem, adres IP Twojego urządzenia przechowujemy w pamięci serwera przez najwyżej godzinę. Nie zapisujemy go w kalendarzu ani w wiadomościach e-mail.",
    ],
  },
  {
    heading: "Okres przechowywania",
    body: [
      "Dane przechowywane są przez okres niezbędny do realizacji zapytania lub rezerwacji, a następnie usuwane lub anonimizowane.",
      "Odrzuconą rezerwację usuwamy z kalendarza od razu po jej odrzuceniu.",
    ],
  },
  {
    heading: "Twoje prawa",
    body: [
      "Masz prawo dostępu do swoich danych, ich sprostowania, usunięcia lub ograniczenia przetwarzania, prawo do przenoszenia danych oraz prawo sprzeciwu wobec ich przetwarzania.",
      "Zgodę możesz wycofać w dowolnym momencie. Wycofanie zgody nie wpływa na zgodność z prawem przetwarzania, którego dokonano przed jej wycofaniem.",
      "Masz też prawo wnieść skargę do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa).",
    ],
  },
  {
    heading: "Kontakt w sprawie danych",
    body: [
      "W sprawie dostępu, poprawy lub usunięcia swoich danych osobowych prosimy o kontakt poprzez formularz dostępny w zakładce Kontakt.",
    ],
  },
];

export default function PolitykaPrywatnosciPage() {
  return (
    <LegalPageLayout
      eyebrow="Prywatność"
      title="Polityka prywatności"
      sections={SECTIONS}
    />
  );
}
