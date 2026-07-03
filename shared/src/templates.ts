/**
 * The default starter résumé shown on first load (like Overleaf's blank doc).
 * Compiles with pdflatex + the installed base packages (geometry, enumitem,
 * titlesec, xcolor, hyperref, fontawesome5). Kept deliberately clean and
 * single-column so it is ATS-friendly out of the box.
 */
export const DEFAULT_RESUME_TEX = String.raw`\documentclass[10pt,letterpaper]{article}
\usepackage[margin=1.5cm]{geometry}
\usepackage[T1]{fontenc}
\usepackage{helvet}
\renewcommand{\familydefault}{\sfdefault}
\usepackage{enumitem}
\usepackage{titlesec}
\usepackage{xcolor}
\usepackage[hidelinks]{hyperref}

\definecolor{ink}{HTML}{1A1714}
\definecolor{accent}{HTML}{1D4E6F}

\titleformat{\section}{\large\bfseries\color{accent}}{}{0em}{}[\color{accent}\titlerule]
\titlespacing{\section}{0pt}{0.8em}{0.35em}
\setlist[itemize]{leftmargin=1.1em, itemsep=1.5pt, topsep=1.5pt, parsep=0pt}
\setlength{\parindent}{0pt}
\pagestyle{empty}
\color{ink}

% \entry{role}{dates}{org}{location} -- title/org wrap; dates stay right-aligned.
\newcommand{\entry}[4]{%
  \begin{minipage}[t]{0.70\textwidth}\raggedright\textbf{#1}\end{minipage}\hfill
  \begin{minipage}[t]{0.28\textwidth}\raggedleft{\small #2}\end{minipage}\\[1pt]
  \begin{minipage}[t]{0.70\textwidth}\raggedright\textit{#3}\end{minipage}\hfill
  \begin{minipage}[t]{0.28\textwidth}\raggedleft{\small #4}\end{minipage}\par\vspace{2pt}%
}

\begin{document}

\begin{center}
  {\huge\bfseries Jane Doe}\\[4pt]
  jane.doe@email.com \textbar\ (555) 010-2030 \textbar\ linkedin.com/in/janedoe \textbar\ Berlin, DE
\end{center}

\section{Summary}
Backend engineer with 6+ years building reliable, high-throughput services.
Focused on latency, observability, and clean API design.

\section{Experience}
\entry{Senior Backend Engineer}{2022 -- Present}{Acme Corp}{Berlin}
\begin{itemize}
  \item Cut p99 latency 38\% by resharding the write path and adding read replicas.
  \item Led the migration of 40+ services to a typed gRPC contract, cutting integration bugs by half.
\end{itemize}

\entry{Backend Engineer}{2019 -- 2022}{Globex}{Remote}
\begin{itemize}
  \item Built an event pipeline processing 2B+ events/day with exactly-once semantics.
\end{itemize}

\section{Education}
\entry{B.Sc. Computer Science}{2015 -- 2019}{TU Munich}{Munich}

\section{Skills}
\textbf{Languages:} Go, TypeScript, Python \\
\textbf{Infrastructure:} PostgreSQL, Kafka, Kubernetes, gRPC, AWS, Terraform

\end{document}
`;
